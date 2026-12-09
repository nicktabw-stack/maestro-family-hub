import { describe, it } from "node:test";
import { strictEqual, ok } from "node:assert";
import { readFileSync } from "node:fs";

const url = process.env["SECURITY_CHECK_URL"];
const key = process.env["SECURITY_CHECK_KEY"];
const sessionPath = process.env["SECURITY_CHECK_SESSION"];
const enabled = Boolean(url && key && sessionPath);

describe("live security access regression", { skip: !enabled }, () => {
  const session = enabled
    ? (JSON.parse(readFileSync(sessionPath!, "utf8")) as { access_token: string; user_id: string })
    : null;
  async function request(path: string, signed = false, body?: object) {
    return fetch(`${url}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        apikey: key!,
        Authorization: `Bearer ${signed ? session!.access_token : key}`,
        "Content-Type": "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }
  it("denies anonymous reads of every application table", async () => {
    for (const table of [
      "profiles",
      "user_roles",
      "maitres",
      "familles",
      "enfants",
      "affectations",
      "cours",
      "cours_positions",
      "avis_mensuels",
      "paiements",
      "alertes",
      "demandes_suppression",
      "push_devices",
      "push_events",
      "push_deliveries",
      "manual_course_requests",
    ]) {
      const response = await request(`/rest/v1/${table}?select=*&limit=1`);
      if (response.ok) strictEqual(((await response.json()) as unknown[]).length, 0, table);
      else ok([401, 403].includes(response.status), `${table}: ${response.status}`);
    }
  });
  it("denies anonymous payment reports and parent confirmations", async () => {
    for (const [name, body] of [
      ["signaler_paiement", {}],
      ["confirmer_cours", { _cours_id: "00000000-0000-0000-0000-000000000000" }],
    ] as const) {
      const response = await request(`/rest/v1/rpc/${name}`, false, body);
      ok([401, 403, 404].includes(response.status), name);
    }
  });
  it("never grants an administrator role through the retired claim", async () => {
    const response = await request("/rest/v1/rpc/claim_admin_role", true, {});
    ok([401, 403, 404].includes(response.status));
  });
  it("blocks authenticated access to legacy course helpers", async () => {
    const inputs = {
      demarrer_cours: { _enfant_id: "00000000-0000-0000-0000-000000000000", _lat: 0, _lng: 0 },
      terminer_cours: { _cours_id: "00000000-0000-0000-0000-000000000000" },
      saisir_cours_manuel: {
        _enfant_id: "00000000-0000-0000-0000-000000000000",
        _date: "2099-01-01",
        _debut: "08:00",
        _fin: "09:00",
      },
      saisir_cours_manuel_unique: {
        _request_id: "00000000-0000-0000-0000-000000000000",
        _enfant_id: "00000000-0000-0000-0000-000000000000",
        _date: "2099-01-01",
        _debut: "08:00",
        _fin: "09:00",
      },
    };
    for (const [name, body] of Object.entries(inputs)) {
      const response = await request(`/rest/v1/rpc/${name}`, true, body);
      ok([401, 403, 404].includes(response.status), name);
    }
  });
  it("allows the existing administrator to read account records", async () => {
    for (const table of ["familles", "maitres", "user_roles", "cours_positions"]) {
      const response = await request(`/rest/v1/${table}?select=id&limit=1`, true);
      strictEqual(response.status, 200, table);
    }
  });
  it("does not disclose another account role through has_role", async () => {
    const response = await request("/rest/v1/user_roles?select=user_id,role", true);
    strictEqual(response.status, 200);
    const roles = (await response.json()) as { user_id: string; role: string }[];
    const other = roles.find((row) => row.user_id !== session!.user_id);
    ok(other, "A second account is required to exercise role isolation");
    const probe = await request("/rest/v1/rpc/has_role", true, {
      _user_id: other.user_id,
      _role: other.role,
    });
    strictEqual(probe.status, 200);
    strictEqual(await probe.json(), false);
    const own = await request("/rest/v1/rpc/has_role", true, {
      _user_id: session!.user_id,
      _role: "admin",
    });
    strictEqual(await own.json(), true);
  });
});
