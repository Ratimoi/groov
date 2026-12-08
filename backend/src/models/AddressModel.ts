import { PrismaClient, type Endereco } from "@prisma/client";
import prisma from "../config/prisma";
import type { AddressCreateData } from "../utils/addressInput";

const LIMITE = 100;

export class AddressModel {
  private prismaClient: PrismaClient;

  constructor(prismaClient: PrismaClient = prisma) {
    this.prismaClient = prismaClient;
  }

  // Busca por parte do nome, da cidade ou do bairro (sem diferenciar maiúsculas).
  async findAll(busca?: string): Promise<Endereco[]> {
    const termo = busca?.trim();
    const contem = (campo: "nome" | "cidade" | "bairro") => ({ [campo]: { contains: termo, mode: "insensitive" as const } });
    return this.prismaClient.endereco.findMany({
      where: termo ? { OR: [contem("nome"), contem("cidade"), contem("bairro")] } : undefined,
      orderBy: [{ cidade: "asc" }, { nome: "asc" }],
      take: LIMITE,
    });
  }

  async create(data: AddressCreateData): Promise<Endereco> {
    return this.prismaClient.endereco.create({ data });
  }
}
