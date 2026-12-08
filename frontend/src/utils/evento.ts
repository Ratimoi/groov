import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

type LoteComPreco = { preco: string | number; quantidade?: number };

// `preco` chega como string ("180" nos lotes embutidos, "180.00" nas rotas de lotes).
export function menorPreco(lotes?: LoteComPreco[] | null): number | null {
  const precos = (lotes ?? []).map((lote) => Number(lote.preco)).filter((preco) => !Number.isNaN(preco));
  return precos.length ? Math.min(...precos) : null;
}

// O local do evento vem de `evento.endereco`; `nomeLocal`/`cidade` só existem em dados antigos.
type ComLocal = {
  endereco?: { nome?: string | null; cidade?: string | null } | null;
  nomeLocal?: string | null;
  cidade?: string | null;
};

export const nomeDoLocal = (evento?: ComLocal | null): string | null => evento?.endereco?.nome ?? evento?.nomeLocal ?? null;
export const cidadeDoLocal = (evento?: ComLocal | null): string | null => evento?.endereco?.cidade ?? evento?.cidade ?? null;

export function formatarPreco(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return "";
  const numero = Number(valor);
  const texto = Number.isInteger(numero) ? String(numero) : numero.toFixed(2).replace(".", ",");
  return `R$ ${texto}`;
}

// `comecaEm` e `terminaEm` já carregam data e hora.
export function formatarDataHora(comecaEm?: Date | string | null): string {
  if (!comecaEm) return "";
  return format(new Date(comecaEm), "dd MMM • HH:mm", { locale: ptBR });
}

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// "Sex, 27 Out • 19h" (ou "19h30"), para os cards da busca.
export function formatarDataCurta(comecaEm?: Date | string | null): string {
  if (!comecaEm) return "";
  const data = new Date(comecaEm);
  const mes = format(data, "MMM", { locale: ptBR });
  const dia = `${DIAS_SEMANA[data.getDay()]}, ${format(data, "dd")} ${mes.charAt(0).toUpperCase()}${mes.slice(1)}`;
  const hora = data.getMinutes() === 0 ? format(data, "H'h'") : format(data, "H'h'mm");
  return `${dia} • ${hora}`;
}

export function formatarIntervalo(comecaEm?: Date | string | null, terminaEm?: Date | string | null): string {
  if (!comecaEm) return "";
  const inicio = format(new Date(comecaEm), "dd MMM • HH:mm", { locale: ptBR });
  return terminaEm ? `${inicio} - ${format(new Date(terminaEm), "HH:mm")}` : inicio;
}

export function calcularContagem(alvo: Date | string | null | undefined, agora = Date.now()) {
  const restante = alvo ? Math.max(0, new Date(alvo).getTime() - agora) : 0;
  const segundosTotais = Math.floor(restante / 1000);
  return {
    dias: Math.floor(segundosTotais / 86400),
    horas: Math.floor((segundosTotais % 86400) / 3600),
    minutos: Math.floor((segundosTotais % 3600) / 60),
    segundos: segundosTotais % 60,
    encerrado: restante === 0,
  };
}

// "04:15:32": horas somam os dias, para o prazo de uma compra em grupo (até 30 dias).
export function formatarRestante(contagem: ReturnType<typeof calcularContagem>): string {
  const horas = contagem.dias * 24 + contagem.horas;
  return [horas, contagem.minutos, contagem.segundos].map((valor) => String(valor).padStart(2, "0")).join(":");
}
