import { beforeEach, describe, expect, test, vi } from "vitest";
import { attendeeId } from "./routes";

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock("firebase-admin/auth", () => ({ getAuth: () => ({ verifyIdToken }) }));

const withAuth = (authorization?: string) =>
  new Request("http://localhost/api/scan", { method: "POST", headers: authorization ? { authorization } : {} });

describe("attendeeId", () => {
  beforeEach(() => {
    verifyIdToken.mockReset();
  });

  test("no Authorization header: null, nothing verified", async () => {
    expect(await attendeeId(withAuth())).toBeNull();
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  test.each(["Basic abc", "Bearer", "Bearer ", "Bearer a b", "bearer abc", "abc"])("malformed %j: null, nothing verified", async (header) => {
    expect(await attendeeId(withAuth(header))).toBeNull();
    expect(verifyIdToken).not.toHaveBeenCalled();
  });

  test("a token Firebase rejects: null", async () => {
    verifyIdToken.mockRejectedValue(new Error("auth/argument-error"));
    expect(await attendeeId(withAuth("Bearer forged"))).toBeNull();
  });

  test("a valid token: its uid", async () => {
    verifyIdToken.mockResolvedValue({ uid: "attendee-1" });
    expect(await attendeeId(withAuth("Bearer good"))).toBe("attendee-1");
    expect(verifyIdToken).toHaveBeenCalledWith("good");
  });
});
