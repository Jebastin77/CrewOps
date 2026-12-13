import { describe, it, expect, beforeAll, afterAll, beforeEach } from "@jest/globals";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import app from "../app.js";
import User from "../models/userModel.js";
import { DB_TESTS_ENABLED, connectTestDb, clearTestDb, disconnectTestDb } from "./helpers/dbTestHarness.js";

// REQUIRES MONGODB: runs only with RUN_DB_TESTS=true and MONGO_TEST_URI set.
// Reported as "skipped" otherwise. Never counted as passed without execution.
const describeDb = DB_TESTS_ENABLED ? describe : describe.skip;

const person = { name: "Ana Responder", email: "Ana@Example.com", password: "secret123" };

describeDb("User API (database)", () => {
  beforeAll(async () => {
    await connectTestDb();
    await User.init();
  });
  beforeEach(clearTestDb);
  afterAll(disconnectTestDb);

  it("registers a user, lowercases the email, and returns a token without passwordHash", async () => {
    const res = await request(app).post("/api/users/register").send(person);
    expect(res.status).toBe(201);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.email).toBe("ana@example.com");
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain("secret123");
  });

  it("stores a bcrypt hash, never the plain password", async () => {
    await request(app).post("/api/users/register").send(person);
    const stored = await User.findOne({ email: "ana@example.com" }).select("+passwordHash");
    expect(stored.passwordHash).not.toBe("secret123");
    expect(await bcrypt.compare("secret123", stored.passwordHash)).toBe(true);
  });

  it("rejects a duplicate email with 409", async () => {
    await request(app).post("/api/users/register").send(person);
    const res = await request(app).post("/api/users/register").send({ ...person, email: "ANA@example.com" });
    expect(res.status).toBe(409);
  });

  it("logs in with correct credentials", async () => {
    await request(app).post("/api/users/register").send(person);
    const res = await request(app).post("/api/users/login").send({ email: person.email, password: person.password });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
  });

  it("returns the same 401 for a wrong password and an unknown email", async () => {
    await request(app).post("/api/users/register").send(person);
    const wrong = await request(app).post("/api/users/login").send({ email: person.email, password: "wrong999" });
    const unknown = await request(app).post("/api/users/login").send({ email: "nobody@example.com", password: "wrong999" });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it("returns the current user for a valid token", async () => {
    const reg = await request(app).post("/api/users/register").send(person);
    const res = await request(app).get("/api/users/me").set("Authorization", `Bearer ${reg.body.data.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe("ana@example.com");
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  it("rejects an expired token", async () => {
    const reg = await request(app).post("/api/users/register").send(person);
    const expired = jwt.sign(
      { id: reg.body.data.user.id, exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET
    );
    const res = await request(app).get("/api/users/me").set("Authorization", `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.message).toBe("Token has expired");
  });

  it("rejects a token whose user was deleted", async () => {
    const reg = await request(app).post("/api/users/register").send(person);
    await User.deleteOne({ email: "ana@example.com" });
    const res = await request(app).get("/api/users/me").set("Authorization", `Bearer ${reg.body.data.token}`);
    expect(res.status).toBe(401);
  });
});
