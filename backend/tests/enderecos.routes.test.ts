import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { logadoComo } from "./helpers/auth";
import { prismaMock, resetPrismaMock } from "./helpers/prismaMock";

vi.mock("../src/config/prisma", () => ({ default: prismaMock }));

const { default: app } = await import("../src/app");

const valido = { nome: "Arena Pulse", cidade: "Pelotas", latitude: -31.76, longitude: -52.34 };

describe("GET /enderecos", () => {
  beforeEach(resetPrismaMock);

  it("é público e lista por cidade e nome", async () => {
    const enderecos = [{ id: "e1", nome: "Arena Pulse", cidade: "Pelotas" }];
    prismaMock.endereco.findMany.mockResolvedValue(enderecos);

    const res = await request(app).get("/enderecos");

    expect(res.status).toBe(200);
    expect(res.body).toEqual(enderecos);
    expect(prismaMock.endereco.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: undefined, orderBy: [{ cidade: "asc" }, { nome: "asc" }] }),
    );
  });

  it("filtra por nome, cidade ou bairro com ?q=", async () => {
    prismaMock.endereco.findMany.mockResolvedValue([]);

    await request(app).get("/enderecos").query({ q: " arena " });

    const where = prismaMock.endereco.findMany.mock.calls[0][0].where;
    expect(where.OR).toHaveLength(3);
    expect(where.OR[0]).toEqual({ nome: { contains: "arena", mode: "insensitive" } });
  });
});

describe("POST /enderecos", () => {
  beforeEach(resetPrismaMock);

  it("exige login", async () => {
    const res = await request(app).post("/enderecos").send(valido);

    expect(res.status).toBe(401);
    expect(prismaMock.endereco.create).not.toHaveBeenCalled();
  });

  it("cria o local e devolve 201; opcionais ausentes viram null", async () => {
    prismaMock.endereco.create.mockResolvedValue({ id: "e9", ...valido });

    const res = await request(app).post("/enderecos").set(logadoComo("usr-1")).send({ ...valido, bairro: "  Centro ", cep: "" });

    expect(res.status).toBe(201);
    expect(prismaMock.endereco.create).toHaveBeenCalledWith({
      data: { ...valido, bairro: "Centro", cep: null, logradouro: null, numero: null, complemento: null, estado: null },
    });
  });

  it.each([
    ["sem nome", { ...valido, nome: " " }, "nome é obrigatório"],
    ["sem cidade", { ...valido, cidade: undefined }, "cidade é obrigatório"],
    ["sem latitude", { ...valido, latitude: undefined }, "latitude"],
    ["latitude fora da faixa", { ...valido, latitude: 91 }, "latitude deve estar entre"],
    ["longitude como texto", { ...valido, longitude: "-52.3" }, "longitude"],
    ["longitude fora da faixa", { ...valido, longitude: -181 }, "longitude deve estar entre"],
    ["nome grande demais", { ...valido, nome: "x".repeat(201) }, "nome deve ter no máximo"],
  ])("recusa %s com 400", async (_titulo, corpo, trecho) => {
    const res = await request(app).post("/enderecos").set(logadoComo("usr-1")).send(corpo);

    expect(res.status).toBe(400);
    expect(res.body.error ?? res.body.message).toContain(trecho);
    expect(prismaMock.endereco.create).not.toHaveBeenCalled();
  });
});
