import type { EnderecoType } from "./EnderecoType";

export type Coordenadas = { lat: number; lng: number };

// Pelotas: onde o mapa abre enquanto a localização da pessoa não chega (ou se ela negar).
export const CENTRO_PADRAO: Coordenadas = { lat: -31.7654, lng: -52.3376 };

export type Rota = {
  pontos: [number, number][]; // [lat, lng], já no formato do Leaflet
  distanciaKm: number;
  duracaoSeg: number;
};

// Distância em linha reta (fórmula de Haversine).
export function distanciaKm(a: Coordenadas, b: Coordenadas): number {
  const raio = 6371;
  const rad = (graus: number) => (graus * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * raio * Math.asin(Math.sqrt(h));
}

export function formatarDistancia(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km >= 100) return `${Math.round(km)} km`;
  return `${km.toFixed(1).replace(".", ",")} km`;
}

export function formatarDuracao(segundos: number): string {
  const minutos = Math.max(1, Math.round(segundos / 60));
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
}

// Linha abaixo do nome do local: "Praça Coronel Pedro Osório, 160 • Centro • Pelotas"
export function ruaEndereco(endereco: EnderecoType): string {
  const rua = [endereco.logradouro, endereco.numero].filter(Boolean).join(", ");
  return [rua, endereco.bairro, endereco.cidade].filter(Boolean).join(" • ");
}

// Rota de carro pelo OSRM (mesmo serviço do protótipo web). null se não houver caminho por terra.
export async function calcularRota(origem: Coordenadas, destino: Coordenadas): Promise<Rota | null> {
  const url =
    `https://router.project-osrm.org/route/v1/driving/` +
    `${origem.lng},${origem.lat};${destino.lng},${destino.lat}?overview=full&geometries=geojson`;
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`OSRM ${resposta.status}`);
  const dados = await resposta.json();
  const rota = dados.routes?.[0];
  if (!rota) return null;
  return {
    pontos: rota.geometry.coordinates.map(([lng, lat]: [number, number]) => [lat, lng]),
    distanciaKm: rota.distance / 1000,
    duracaoSeg: rota.duration,
  };
}

// Endereço digitado -> coordenadas, pelo Nominatim (OpenStreetMap). Prefere resultados perto da pessoa.
export async function geocodificar(texto: string, perto?: Coordenadas | null): Promise<(Coordenadas & { nome: string }) | null> {
  const params = new URLSearchParams({ format: "json", limit: "1", countrycodes: "br", q: texto });
  if (perto) {
    // Caixa de ~50 km ao redor da pessoa; fora dela o Nominatim ainda pode responder.
    const d = 0.5;
    params.set("viewbox", [perto.lng - d, perto.lat + d, perto.lng + d, perto.lat - d].join(","));
  }
  const resposta = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { "Accept-Language": "pt-BR", "User-Agent": "Groov/1.0 (app de eventos)" },
  });
  if (!resposta.ok) throw new Error(`Nominatim ${resposta.status}`);
  const dados = await resposta.json();
  if (!dados.length) return null;
  return { lat: parseFloat(dados[0].lat), lng: parseFloat(dados[0].lon), nome: dados[0].display_name };
}

// Busca sem diferenciar acentos e maiúsculas ("teatro" acha "Theatro").
export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
