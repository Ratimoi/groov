import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { MaterialIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { EventoType } from "../utils";
import type { EnderecoType } from "../utils/EnderecoType";
import { api } from "../utils/api";
import { formatarDataHora, formatarPreco, menorPreco } from "../utils/evento";
import {
  CENTRO_PADRAO,
  calcularRota,
  distanciaKm,
  formatarDistancia,
  formatarDuracao,
  geocodificar,
  normalizar,
  ruaEndereco,
  type Rota,
} from "../utils/mapa";
import { useEspacoInferior } from "../hooks/useEspacoNavBar";
import { useLocalizacao } from "../hooks/useLocalizacao";
import { criarHtmlMapa } from "../components/htmlMapa";

const TODOS = "Todos";
const MARGEM = 20;

// Vários eventos podem acontecer no mesmo endereço: um pin por endereço.
type Local = { endereco: EnderecoType; eventos: EventoType[] };

type AcaoStatus = "recarregarMapa" | "recarregarEventos" | "localizacao";

type MensagemMapa = { tipo: "pronto" } | { tipo: "erro" } | { tipo: "mapa" } | { tipo: "pin"; id: string };

function textoPreco(eventos: EventoType[]): { rotulo: string; gratuito: boolean } {
  if (eventos.length > 1) return { rotulo: `${eventos.length} eventos`, gratuito: false };
  const preco = menorPreco(eventos[0].lotes);
  if (preco === null) return { rotulo: "Em breve", gratuito: false };
  if (preco === 0) return { rotulo: "Gratuito", gratuito: true };
  return { rotulo: formatarPreco(preco), gratuito: false };
}

// Qual local abrir e qual evento mostrar no card quando o mapa vem do "Como chegar" de um evento.
function escolherDestino(lista: EventoType[], eventoId: string): { enderecoId: string; indice: number } | null {
  const alvo = lista.find((evento) => evento.id === eventoId);
  const endereco = alvo?.endereco;
  if (!alvo || !endereco) return null;
  // Mesma ordem do card (por data), para o índice apontar para o evento certo.
  const doMesmoLocal = lista
    .filter((evento) => evento.endereco?.id === endereco.id)
    .sort((a, b) => new Date(a.comecaEm).getTime() - new Date(b.comecaEm).getTime());
  return { enderecoId: endereco.id, indice: Math.max(0, doMesmoLocal.findIndex((evento) => evento.id === alvo.id)) };
}

export default function TelaMapa() {
  const insets = useSafeAreaInsets();
  const espacoInferior = useEspacoInferior();
  // WebView<object>: o react-native-webview 14 declara WebView<P = undefined>, e WebViewProps & undefined
  // vira `never` no TypeScript (o JSX recusaria todas as props).
  const webRef = useRef<WebView<object>>(null);
  const jaCentralizouRef = useRef(false);

  // Vindo do "Como chegar" da tela de detalhes: abre com esse evento escolhido e traça a rota até ele.
  const { eventoId } = useLocalSearchParams<{ eventoId?: string }>();
  const centralizarDestinoRef = useRef(false);
  const calculandoAutoRef = useRef(false);
  // Muda quando a pessoa fecha o card ou toca em outro pin: a rota automática que chegar depois é descartada.
  const geracaoRotaRef = useRef(0);

  const [mapaPronto, setMapaPronto] = useState(false);
  const [erroMapa, setErroMapa] = useState(false);
  const { posicao, situacao, tentarDeNovo } = useLocalizacao();

  const [eventos, setEventos] = useState<EventoType[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState(TODOS);
  const [buscandoEndereco, setBuscandoEndereco] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const [localId, setLocalId] = useState<string | null>(null);
  const [indice, setIndice] = useState(0);
  const [rota, setRota] = useState<Rota | null>(null);
  const [calculandoRota, setCalculandoRota] = useState(false);
  const [rotaAutomatica, setRotaAutomatica] = useState(false);
  const [alturaCard, setAlturaCard] = useState(0);

  // O HTML é montado uma vez só; trocar a string recarregaria o mapa inteiro.
  const html = useMemo(() => criarHtmlMapa(CENTRO_PADRAO), []);

  const executar = useCallback((codigo: string) => {
    webRef.current?.injectJavaScript(`try { ${codigo} } catch (e) {} true;`);
  }, []);

  // Eventos (já vêm com o endereço incluído pelo backend).
  useEffect(() => {
    let cancelado = false;
    api<{ data: EventoType[] }>("/eventos?limit=100")
      .then(async (resposta) => {
        let lista = resposta.data ?? [];
        // O evento do "Como chegar" pode não estar entre os 100 da lista: busca só ele.
        if (eventoId && !lista.some((evento) => evento.id === eventoId)) {
          try {
            lista = [...lista, await api<EventoType>(`/eventos/${eventoId}`)];
          } catch (error) {
            console.error("Erro ao buscar o evento do mapa:", error);
          }
        }
        if (cancelado) return;
        setEventos(lista);
        if (!eventoId) return;
        const destino = escolherDestino(lista, eventoId);
        if (!destino) {
          setAviso("Não foi possível mostrar esse evento no mapa.");
          return;
        }
        setLocalId(destino.enderecoId);
        setIndice(destino.indice);
        setRotaAutomatica(true);
        centralizarDestinoRef.current = true;
      })
      .catch((error) => {
        console.error("Erro ao buscar eventos:", error);
        if (!cancelado) setErro(true);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [tentativa, eventoId]);

  const tentarEventosDeNovo = () => {
    setCarregando(true);
    setErro(false);
    setTentativa((valor) => valor + 1);
  };

  // Mensagem temporária no topo (busca sem resultado, rota não encontrada...).
  useEffect(() => {
    if (!aviso) return;
    const timer = setTimeout(() => setAviso(null), 4000);
    return () => clearTimeout(timer);
  }, [aviso]);

  const categorias = useMemo(() => {
    const nomes = eventos.map((evento) => evento.categoria?.nome).filter((nome): nome is string => !!nome);
    return [TODOS, ...Array.from(new Set(nomes))];
  }, [eventos]);

  const locais = useMemo(() => {
    const termo = normalizar(busca.trim());
    const porEndereco = new Map<string, Local>();
    for (const evento of eventos) {
      const endereco = evento.endereco;
      if (!endereco || !Number.isFinite(endereco.latitude) || !Number.isFinite(endereco.longitude)) continue;
      if (categoria !== TODOS && evento.categoria?.nome !== categoria) continue;
      if (termo) {
        const alvo = normalizar(
          [evento.titulo, evento.categoria?.nome, endereco.nome, endereco.bairro, endereco.logradouro, endereco.cidade]
            .filter(Boolean)
            .join(" "),
        );
        if (!alvo.includes(termo)) continue;
      }
      const local = porEndereco.get(endereco.id);
      if (local) local.eventos.push(evento);
      else porEndereco.set(endereco.id, { endereco, eventos: [evento] });
    }
    for (const local of porEndereco.values()) {
      local.eventos.sort((a, b) => new Date(a.comecaEm).getTime() - new Date(b.comecaEm).getTime());
    }
    return Array.from(porEndereco.values());
  }, [eventos, busca, categoria]);

  // Se a busca ou o filtro esconder o local aberto, o card some junto.
  const localSelecionado = locais.find((local) => local.endereco.id === localId) ?? null;
  const evento = localSelecionado?.eventos[Math.min(indice, localSelecionado.eventos.length - 1)] ?? null;

  // Espaço livre embaixo para o mapa não enquadrar nada atrás do card.
  const folgaInferior = espacoInferior + (localSelecionado ? alturaCard || 220 : 0) + 24;

  const pins = useMemo(
    () =>
      locais.map((local) => ({
        id: local.endereco.id,
        lat: local.endereco.latitude,
        lng: local.endereco.longitude,
        ...textoPreco(local.eventos),
      })),
    [locais],
  );

  useEffect(() => {
    if (mapaPronto) executar(`groov.setPins(${JSON.stringify(pins)}, ${JSON.stringify(localSelecionado?.endereco.id ?? null)})`);
  }, [mapaPronto, pins, localSelecionado, executar]);

  // O mapa parte da localização atual: na primeira posição recebida, centraliza nela.
  useEffect(() => {
    if (!mapaPronto || !posicao) return;
    executar(`groov.setUsuario(${posicao.lat}, ${posicao.lng})`);
    // Com destino, o mapa fica no evento (e depois enquadra a rota) em vez de pular para a pessoa.
    if (!jaCentralizouRef.current && !eventoId) {
      jaCentralizouRef.current = true;
      executar(`groov.centralizar(${posicao.lat}, ${posicao.lng}, 14)`);
    }
  }, [mapaPronto, posicao, eventoId, executar]);

  useEffect(() => {
    if (mapaPronto) executar(`groov.setRota(${JSON.stringify(rota?.pontos ?? [])}, ${folgaInferior})`);
    // folgaInferior fica de fora: mudar a altura do card não deve reenquadrar a rota.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapaPronto, rota, executar]);

  // Com o mapa pronto, vai até o local do evento pedido.
  useEffect(() => {
    if (!mapaPronto || !localSelecionado || !centralizarDestinoRef.current) return;
    centralizarDestinoRef.current = false;
    executar(`groov.centralizar(${localSelecionado.endereco.latitude}, ${localSelecionado.endereco.longitude}, 15)`);
  }, [mapaPronto, localSelecionado, executar]);

  // Traça a rota até o evento pedido assim que a posição da pessoa chegar.
  useEffect(() => {
    if (!rotaAutomatica || !posicao || !localSelecionado || calculandoAutoRef.current) return;
    calculandoAutoRef.current = true;
    const geracao = geracaoRotaRef.current;
    const destino = { lat: localSelecionado.endereco.latitude, lng: localSelecionado.endereco.longitude };
    calcularRota(posicao, destino)
      .then((encontrada) => {
        if (geracao !== geracaoRotaRef.current) return;
        if (encontrada) setRota(encontrada);
        else setAviso("Nenhuma rota por terra até esse local.");
      })
      .catch((error) => {
        console.error("Erro ao calcular rota:", error);
        if (geracao === geracaoRotaRef.current) setAviso("Não foi possível calcular a rota.");
      })
      .finally(() => {
        calculandoAutoRef.current = false;
        setRotaAutomatica(false);
      });
  }, [rotaAutomatica, posicao, localSelecionado]);

  const fecharCard = () => {
    geracaoRotaRef.current += 1;
    setRotaAutomatica(false);
    setLocalId(null);
    setRota(null);
  };

  const aoReceberMensagem = (event: WebViewMessageEvent) => {
    let mensagem: MensagemMapa;
    try {
      mensagem = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (mensagem.tipo === "pronto") {
      setErroMapa(false);
      setMapaPronto(true);
    } else if (mensagem.tipo === "erro") {
      setErroMapa(true);
    } else if (mensagem.tipo === "mapa") {
      fecharCard();
    } else if (mensagem.tipo === "pin") {
      Keyboard.dismiss();
      geracaoRotaRef.current += 1;
      setRotaAutomatica(false);
      setLocalId(mensagem.id);
      setIndice(0);
      setRota(null);
    }
  };

  const centralizarEmMim = () => {
    if (posicao) executar(`groov.centralizar(${posicao.lat}, ${posicao.lng}, 15)`);
    else tentarDeNovo();
  };

  // Enter na busca: enquadra os eventos encontrados; se não houver nenhum, procura o endereço no mapa.
  const buscar = async () => {
    Keyboard.dismiss();
    const termo = busca.trim();
    if (!termo) return;

    if (locais.length) {
      const pontos = locais.map((local) => [local.endereco.latitude, local.endereco.longitude]);
      executar(`groov.ajustar(${JSON.stringify(pontos)}, ${folgaInferior})`);
      return;
    }

    setBuscandoEndereco(true);
    try {
      const achado = await geocodificar(termo, posicao);
      if (!achado) {
        setAviso("Nenhum evento ou endereço encontrado.");
        return;
      }
      setBusca("");
      executar(`groov.setBusca(${achado.lat}, ${achado.lng}); groov.centralizar(${achado.lat}, ${achado.lng}, 15)`);
    } catch (error) {
      console.error("Erro ao buscar endereço:", error);
      setAviso("Não foi possível buscar o endereço.");
    } finally {
      setBuscandoEndereco(false);
    }
  };

  const tracarRota = async () => {
    if (!localSelecionado) return;
    if (!posicao) {
      setAviso("Ative a localização para traçar a rota.");
      tentarDeNovo();
      return;
    }
    if (rota) {
      setRota(null);
      return;
    }
    setCalculandoRota(true);
    try {
      const destino = { lat: localSelecionado.endereco.latitude, lng: localSelecionado.endereco.longitude };
      const encontrada = await calcularRota(posicao, destino);
      if (encontrada) setRota(encontrada);
      else setAviso("Nenhuma rota por terra até esse local.");
    } catch (error) {
      console.error("Erro ao calcular rota:", error);
      setAviso("Não foi possível calcular a rota.");
    } finally {
      setCalculandoRota(false);
    }
  };

  // Botão da faixa de status. Guarda só o tipo da ação: uma função que lê webRef dentro de um valor
  // usado na renderização faz o React Compiler acusar "acesso a ref durante o render".
  const executarAcaoStatus = (tipo: AcaoStatus) => {
    if (tipo === "recarregarMapa") webRef.current?.reload();
    else if (tipo === "recarregarEventos") tentarEventosDeNovo();
    else tentarDeNovo();
  };

  // Uma faixa de status por vez, da mais importante para a menos.
  let status: { texto: string; acao?: { rotulo: string; tipo: AcaoStatus } } | null = null;
  if (erroMapa) status = { texto: "Sem conexão para carregar o mapa.", acao: { rotulo: "Recarregar", tipo: "recarregarMapa" } };
  else if (erro) status = { texto: "Não foi possível carregar os eventos.", acao: { rotulo: "Tentar de novo", tipo: "recarregarEventos" } };
  else if (aviso) status = { texto: aviso };
  else if (situacao === "negada") status = { texto: "Permita a localização para ver o que está perto de você.", acao: { rotulo: "Permitir", tipo: "localizacao" } };
  else if (situacao === "indisponivel") status = { texto: "Não conseguimos sua localização. O GPS está ligado?", acao: { rotulo: "Tentar", tipo: "localizacao" } };
  else if (!carregando && eventos.length > 0 && locais.length === 0 && !busca.trim()) status = { texto: "Nenhum evento com endereço nesta categoria." };
  const acaoStatus = status?.acao?.tipo;

  const distancia = evento?.endereco && posicao
    ? `${formatarDistancia(distanciaKm(posicao, { lat: evento.endereco.latitude, lng: evento.endereco.longitude }))} de você`
    : null;
  const meta = evento ? [formatarDataHora(evento.comecaEm), distancia].filter(Boolean).join(" • ") : "";
  const precoEvento = evento ? menorPreco(evento.lotes) : null;

  return (
    <View className="flex-1 bg-background">
      <WebView<object>
        ref={webRef}
        // O OpenStreetMap recusa tiles pedidos sem origem; o baseUrl dá uma origem à página.
        source={{ html, baseUrl: "https://groov.app/" }}
        originWhitelist={["*"]}
        onMessage={aoReceberMensagem}
        onContentProcessDidTerminate={() => webRef.current?.reload()}
        onLoadStart={() => {
          // Recarregou (ex.: o Android matou o WebView): volta a centralizar na pessoa.
          setMapaPronto(false);
          jaCentralizouRef.current = false;
        }}
        style={{ flex: 1, backgroundColor: "#0a0a0f" }}
        scrollEnabled={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
      />

      {/* Busca e filtros flutuando sobre o mapa */}
      <View pointerEvents="box-none" className="absolute inset-x-0 top-0 gap-base" style={{ paddingTop: insets.top + 12 }}>
        <View className="mx-margin-mobile flex-row items-center gap-base">
          {router.canGoBack() && (
            <TouchableOpacity
              onPress={() => router.back()}
              accessibilityLabel="Voltar"
              activeOpacity={0.8}
              className="h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-black/85"
            >
              <MaterialIcons name="arrow-back" size={22} color="#ffffff" />
            </TouchableOpacity>
          )}
        <View className="h-12 flex-1 flex-row items-center rounded-xl border border-white/15 bg-black/85">
          <MaterialIcons name="search" size={20} color="#d4c0d7" style={{ paddingLeft: 14, paddingRight: 8 }} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            onSubmitEditing={buscar}
            placeholder="Buscar endereço, local ou evento..."
            placeholderTextColor="#a1a1aa"
            returnKeyType="search"
            className="h-full flex-1 font-body-md text-body-md text-white"
          />
          {buscandoEndereco ? (
            <ActivityIndicator color="#bc13fe" style={{ marginRight: 14 }} />
          ) : busca ? (
            <TouchableOpacity onPress={() => setBusca("")} accessibilityLabel="Limpar busca" hitSlop={8} className="h-12 w-11 items-center justify-center">
              <MaterialIcons name="close" size={18} color="#d4c0d7" />
            </TouchableOpacity>
          ) : null}
        </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-base px-margin-mobile pb-1"
        >
          {categorias.map((nome) => {
            const ativa = nome === categoria;
            return (
              <TouchableOpacity
                key={nome}
                onPress={() => setCategoria(nome)}
                activeOpacity={0.8}
                className={`h-7 justify-center rounded-full border px-3 ${
                  ativa ? "border-primary-container bg-primary-container" : "border-white/15 bg-black/85"
                }`}
              >
                <Text className={`font-label-caps text-label-caps uppercase ${ativa ? "text-white" : "text-zinc-300"}`}>{nome}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {(carregando || status) && (
          <View className="mx-margin-mobile flex-row items-center gap-base rounded-xl border border-white/15 bg-black/85 px-4 py-2">
            {carregando && !status ? (
              <>
                <ActivityIndicator size="small" color="#bc13fe" />
                <Text className="font-body-sm text-body-sm text-zinc-300">Carregando eventos...</Text>
              </>
            ) : status ? (
              <>
                <Text className="flex-1 font-body-sm text-body-sm text-zinc-300">{status.texto}</Text>
                {status.acao && (
                  <TouchableOpacity onPress={() => acaoStatus && executarAcaoStatus(acaoStatus)} hitSlop={8}>
                    <Text className="font-label-caps text-label-caps uppercase text-secondary-container">{status.acao.rotulo}</Text>
                  </TouchableOpacity>
                )}
              </>
            ) : null}
          </View>
        )}
      </View>

      {/* Minha localização */}
      <TouchableOpacity
        onPress={centralizarEmMim}
        accessibilityLabel="Minha localização"
        activeOpacity={0.8}
        className="absolute h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/85"
        style={{ right: MARGEM, bottom: espacoInferior + (localSelecionado ? alturaCard + 12 : 0) }}
      >
        {situacao === "buscando" ? (
          <ActivityIndicator size="small" color="#00eefa" />
        ) : (
          <MaterialIcons name={posicao ? "my-location" : "location-disabled"} size={22} color={posicao ? "#ffffff" : "#9d8ba0"} />
        )}
      </TouchableOpacity>

      {/* Card do evento escolhido no mapa */}
      {localSelecionado && evento && (
        <View
          onLayout={(event) => setAlturaCard(event.nativeEvent.layout.height)}
          className="absolute rounded-xl border border-primary-container/30 bg-black/90 p-gutter"
          style={{ left: MARGEM, right: MARGEM, bottom: espacoInferior - 8 }}
        >
          <View className="mb-2 flex-row items-center justify-between gap-base">
            <View className="h-7 justify-center rounded-full border border-secondary-container/40 bg-secondary-container/10 px-3">
              <Text className="font-label-caps text-label-caps uppercase text-secondary-container">
                {evento.categoria?.nome ?? "Evento"}
              </Text>
            </View>
            <View className="flex-row items-center gap-base">
              <Text className="font-headline-md text-body-lg text-white">
                {precoEvento === null ? "" : precoEvento === 0 ? "Gratuito" : formatarPreco(precoEvento)}
              </Text>
              <TouchableOpacity onPress={fecharCard} accessibilityLabel="Fechar" hitSlop={8}>
                <MaterialIcons name="close" size={20} color="#9d8ba0" />
              </TouchableOpacity>
            </View>
          </View>

          <Text numberOfLines={1} className="mb-1.5 font-headline-md text-headline-md text-white">
            {evento.titulo}
          </Text>

          {/* Nome do local logo abaixo do título; rua, bairro e cidade em seguida, menores. */}
          <View className="mb-1 flex-row items-start gap-1.5">
            <MaterialIcons name="location-on" size={16} color="#a855f7" style={{ marginTop: 3 }} />
            <View className="flex-1">
              <Text numberOfLines={1} className="font-body-md text-body-md text-on-surface">
                {localSelecionado.endereco.nome}
              </Text>
              {!!ruaEndereco(localSelecionado.endereco) && (
                <Text numberOfLines={1} className="font-body-sm text-body-sm text-zinc-400">
                  {ruaEndereco(localSelecionado.endereco)}
                </Text>
              )}
            </View>
          </View>

          {rota && (
            <View className="mb-1 flex-row items-center gap-1.5">
              <MaterialIcons name="directions-car" size={16} color="#00eefa" />
              <Text className="font-body-sm text-body-sm text-secondary-container">
                {formatarDuracao(rota.duracaoSeg)} • {formatarDistancia(rota.distanciaKm)} de carro
              </Text>
            </View>
          )}

          <View className="mt-3 flex-row items-center justify-between gap-stack-md border-t border-white/10 pt-3">
            <Text numberOfLines={2} className="flex-1 font-body-sm text-body-sm text-zinc-400">
              {meta}
            </Text>
            <TouchableOpacity
              onPress={tracarRota}
              disabled={calculandoRota || (rotaAutomatica && !!posicao)}
              accessibilityLabel={rota ? "Esconder rota" : "Traçar rota"}
              activeOpacity={0.8}
              className={`h-10 w-10 items-center justify-center rounded-lg border ${
                rota ? "border-secondary-container bg-secondary-container/15" : "border-white/15"
              }`}
            >
              {calculandoRota || (rotaAutomatica && !!posicao) ? (
                <ActivityIndicator size="small" color="#00eefa" />
              ) : (
                <MaterialIcons name="directions" size={22} color="#00eefa" />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push({ pathname: "/detalhes", params: { id: evento.id } })}
              activeOpacity={0.8}
              className="h-10 justify-center rounded-lg bg-primary-container px-4"
            >
              <Text className="font-headline-md text-body-sm text-white">Ver Detalhes</Text>
            </TouchableOpacity>
          </View>

          {localSelecionado.eventos.length > 1 && (
            <View className="mt-3 flex-row items-center justify-center gap-stack-md">
              <TouchableOpacity
                onPress={() => setIndice((valor) => Math.max(0, valor - 1))}
                disabled={indice === 0}
                accessibilityLabel="Evento anterior"
                hitSlop={8}
              >
                <MaterialIcons name="chevron-left" size={24} color={indice === 0 ? "#504254" : "#ebb2ff"} />
              </TouchableOpacity>
              <Text className="font-label-caps text-label-caps text-zinc-400">
                {indice + 1} DE {localSelecionado.eventos.length} NESTE LOCAL
              </Text>
              <TouchableOpacity
                onPress={() => setIndice((valor) => Math.min(localSelecionado.eventos.length - 1, valor + 1))}
                disabled={indice >= localSelecionado.eventos.length - 1}
                accessibilityLabel="Próximo evento"
                hitSlop={8}
              >
                <MaterialIcons
                  name="chevron-right"
                  size={24}
                  color={indice >= localSelecionado.eventos.length - 1 ? "#504254" : "#ebb2ff"}
                />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
