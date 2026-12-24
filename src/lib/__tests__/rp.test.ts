import { describe, expect, it } from "vitest";
import { deviceLabel, relyingParty } from "../rp";

describe("chave de acesso", () => {
  it("amarra a chave ao endereço do site", () => {
    expect(relyingParty("powerbase-nl.vercel.app", "https")).toEqual({ rpID: "powerbase-nl.vercel.app", origin: "https://powerbase-nl.vercel.app" });
    expect(relyingParty("localhost:3000")).toEqual({ rpID: "localhost", origin: "http://localhost:3000" });
    expect(relyingParty("Powerbase-NL.vercel.app").origin).toBe("https://powerbase-nl.vercel.app");
  });
  it("reconhece o aparelho", () => {
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("iPhone · Safari");
    expect(deviceLabel("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36")).toBe("Android · Chrome");
  });
});
