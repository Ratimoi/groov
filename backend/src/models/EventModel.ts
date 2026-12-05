import { Endereco, Evento, PrismaClient } from "@prisma/client";
import prisma from "../config/prisma";
import type { EventCreateData, EventUpdateData } from "../utils/eventInput";
import type { PaginationParams } from "../utils/pagination";
import { isNotFoundError } from "../utils/prismaErrors";
import { eventoInclude, EventoCompleto } from "../types/event";

export class EventModel {
  private prismaClient: PrismaClient;

  constructor(prismaClient: PrismaClient = prisma) {
    this.prismaClient = prismaClient;
  }

  async findById(id: string): Promise<EventoCompleto | null> {
    return this.prismaClient.evento.findUnique({
      where: { id },
      include: eventoInclude,
    });
  }

  // Endereço do evento; null se o evento não existir.
  async findEndereco(eventoId: string): Promise<Endereco | null> {
    const evento = await this.prismaClient.evento.findUnique({
      where: { id: eventoId },
      select: { endereco: true },
    });
    return evento?.endereco ?? null;
  }

  async create(data: EventCreateData, criadoPorId: string): Promise<Evento> {
    return this.prismaClient.evento.create({
      // Quem cria o evento vira o DONO dele.
      data: { ...data, criadoPorId, equipe: { create: { usuarioId: criadoPorId, funcao: "DONO" } } },
    });
  }

  async update(id: string, data: EventUpdateData): Promise<Evento | null> {
    try {
      return await this.prismaClient.evento.update({
        where: { id },
        data,
      });
    } catch (error) {
      if (isNotFoundError(error)) return null;
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      await this.prismaClient.evento.delete({
        where: { id },
      });
      return true;
    } catch (error) {
      if (isNotFoundError(error)) return false;
      throw error;
    }
  }

  async findPage({ page, limit }: PaginationParams): Promise<{ events: EventoCompleto[]; total: number }> {
    const [events, total] = await Promise.all([
      this.prismaClient.evento.findMany({
        // O id desempata eventos que começam juntos; sem ele as páginas podem repetir ou perder itens.
        orderBy: [{ comecaEm: "asc" }, { id: "asc" }],
        skip: (page - 1) * limit,
        take: limit,
        include: eventoInclude,
      }),
      this.prismaClient.evento.count(),
    ]);
    return { events, total };
  }
}
