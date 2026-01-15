import { NextResponse } from "next/server";
import { db } from "../../../../lib/db";
import { hashPassword } from "../../../../lib/auth";

export async function POST(req) {
  const {
    email,
    password,
    role,
    full_name,
    company_name,
    phone,
  } = await req.json();

  if (!email || !password || !role) {
    return NextResponse.json(
      { error: "Missing required fields" },
      { status: 400 }
    );
  }

  if (!["applicant", "recruiter"].includes(role)) {
    return NextResponse.json(
      { error: "Invalid role" },
      { status: 400 }
    );
  }

  const passwordHash = await hashPassword(password);

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Insert user
    const [userResult] = await connection.query(
      "INSERT INTO users (email, password_hash, role) VALUES (?, ?, ?)",
      [email, passwordHash, role]
    );

    const userId = userResult.insertId;

    // 2. Insert role-specific profile
    if (role === "applicant") {
      await connection.query(
        "INSERT INTO applicants (applicant_id, full_name, phone) VALUES (?, ?, ?)",
        [userId, full_name || "", phone || null]
      );
    }

    if (role === "recruiter") {
      await connection.query(
        "INSERT INTO recruiters (recruiter_id, company_name, phone) VALUES (?, ?, ?)",
        [userId, company_name || "", phone || null]
      );
    }

    await connection.commit();

    return NextResponse.json({
      message: "Registration successful",
      userId,
      role,
    });
  } catch (error) {
    await connection.rollback();

    if (error.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "Email already exists" },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Registration failed" },
      { status: 500 }
    );
  } finally {
    connection.release();
  }
}