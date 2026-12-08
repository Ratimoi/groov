import { asObject, fail } from "./validation";

export type AddressCreateData = {
  nome: string;
  cidade: string;
  latitude: number;
  longitude: number;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  estado: string | null;
  cep: string | null;
};

const MAX_LENGTH = { nome: 200, cidade: 120, logradouro: 200, numero: 20, complemento: 120, bairro: 120, estado: 60, cep: 20 };
type Campo = keyof typeof MAX_LENGTH;

function requiredText(value: unknown, name: Campo): string {
  if (typeof value !== "string" || value.trim() === "") fail(`${name} é obrigatório`);
  return limited(value.trim(), name);
}

// Texto opcional: ausente, `null` ou vazio viram `null`.
function optionalText(value: unknown, name: Campo): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") fail(`${name} deve ser um texto`);
  const text = value.trim();
  return text === "" ? null : limited(text, name);
}

function limited(value: string, name: Campo): string {
  if (value.length > MAX_LENGTH[name]) fail(`${name} deve ter no máximo ${MAX_LENGTH[name]} caracteres`);
  return value;
}

function coordinate(value: unknown, name: "latitude" | "longitude", limit: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(`${name} é obrigatória e deve ser um número`);
  if (value < -limit || value > limit) fail(`${name} deve estar entre -${limit} e ${limit}`);
  return value;
}

export function parseAddressCreate(body: unknown): AddressCreateData {
  const input = asObject(body);
  return {
    nome: requiredText(input.nome, "nome"),
    cidade: requiredText(input.cidade, "cidade"),
    latitude: coordinate(input.latitude, "latitude", 90),
    longitude: coordinate(input.longitude, "longitude", 180),
    logradouro: optionalText(input.logradouro, "logradouro"),
    numero: optionalText(input.numero, "numero"),
    complemento: optionalText(input.complemento, "complemento"),
    bairro: optionalText(input.bairro, "bairro"),
    estado: optionalText(input.estado, "estado"),
    cep: optionalText(input.cep, "cep"),
  };
}
