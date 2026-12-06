// Onde o evento acontece (tabela Endereco do backend). Vem dentro do evento em GET /eventos e GET /eventos/:id.
export type EnderecoType = {
  id: string;
  nome: string;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade: string;
  estado?: string | null;
  cep?: string | null;
  pais: string;
  latitude: number;
  longitude: number;
  criadoEm?: Date;
  atualizadoEm?: Date;
};
