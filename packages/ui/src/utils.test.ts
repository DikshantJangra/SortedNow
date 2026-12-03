import { test } from "node:test"
import assert from "node:assert/strict"
import { safeRedirect } from "./utils"

test("safeRedirect keeps same-origin paths only", () => {
  assert.equal(safeRedirect("/bookings?id=1"), "/bookings?id=1")
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "/\tx", null]) {
    assert.equal(safeRedirect(bad, "/home"), "/home")
  }
})
