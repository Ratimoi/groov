import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useEspacoNavBar } from "../../hooks/useEspacoNavBar";
import { CardEventoBusca } from "../../components/CardEventoBusca";
import type { EventoType } from "../../utils/index";
import { api } from "../../utils/api";
import { cidadeDoLocal, menorPreco, nomeDoLocal } from "../../utils/evento";

const TODOS = "Todos";
const GRATUITOS = "Gratuitos";

type Ordem = "data" | "preco";

const normalizar = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  
export default function Busca() {
  const espacoNavBar = useEspacoNavBar();
  const [eventos, setEventos] = useState<EventoType[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);

  const [busca, setBusca] = useState("");
  const [focado, setFocado] = useState(false);
  const [filtro, setFiltro] = useState(TODOS);
  const [mostrarOrdem, setMostrarOrdem] = useState(false);
  const [ordem, setOrdem] = useState<Ordem>("data");

  useEffect(() => {
    let cancelado = false;
    api<{ data: EventoType[] }>("/eventos?limit=100")
      .then((resposta) => {
        if (!cancelado) setEventos(resposta.data ?? []);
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
  }, [tentativa]);

  const tentarDeNovo = () => {
    setCarregando(true);
    setErro(false);
    setTentativa((valor) => valor + 1);
  };

  // Filtros rápidos: as categorias que têm evento, mais "Gratuitos".
  const filtros = useMemo(() => {
    const nomes = eventos.map((evento) => evento.categoria?.nome).filter((nome): nome is string => !!nome);
    return [TODOS, ...Array.from(new Set(nomes)), GRATUITOS];
  }, [eventos]);

  const resultados = useMemo(() => {
    const termo = normalizar(busca.trim());
    const filtrados = eventos.filter((evento) => {
      if (filtro === GRATUITOS && menorPreco(evento.lotes) !== 0) return false;
      if (filtro !== TODOS && filtro !== GRATUITOS && evento.categoria?.nome !== filtro) return false;
      if (!termo) return true;
      const alvo = normalizar(
        [evento.titulo, evento.categoria?.nome, nomeDoLocal(evento), cidadeDoLocal(evento), evento.endereco?.bairro, ...(evento.tags ?? [])].filter(Boolean).join(" "),
      );
      return alvo.includes(termo);
    });

    const data = (evento: EventoType) => new Date(evento.comecaEm).getTime();
    return filtrados.sort((a, b) => {
      if (ordem === "preco") {
        // Sem lote (preço desconhecido) vai para o fim.
        const pa = menorPreco(a.lotes) ?? Infinity;
        const pb = menorPreco(b.lotes) ?? Infinity;
        if (pa !== pb) return pa - pb;
      }
      return data(a) - data(b);
    });
  }, [eventos, busca, filtro, ordem]);

  const filtrando = busca.trim() !== "" || filtro !== TODOS;

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      {/* Barra de busca */}
      <View className="px-margin-mobile pt-stack-lg">
        <View
          className={`h-12 flex-row items-center rounded-xl border bg-surface-container ${
            focado ? "border-primary-container" : "border-outline-variant/60"
          }`}
        >
          <MaterialIcons name="search" size={22} color="#ebb2ff" style={{ paddingLeft: 12, paddingRight: 8 }} />
          <TextInput
            value={busca}
            onChangeText={setBusca}
            onFocus={() => setFocado(true)}
            onBlur={() => setFocado(false)}
            placeholder="Buscar eventos, workshops, museus..."
            placeholderTextColor="#9d8ba0"
            returnKeyType="search"
            className="h-full flex-1 font-body-md text-body-md text-on-surface"
          />
          {!!busca && (
            <TouchableOpacity onPress={() => setBusca("")} accessibilityLabel="Limpar busca" hitSlop={8} className="h-12 w-9 items-center justify-center">
              <MaterialIcons name="close" size={18} color="#d4c0d7" />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setMostrarOrdem((valor) => !valor)}
            accessibilityLabel="Ordenação"
            accessibilityState={{ expanded: mostrarOrdem }}
            activeOpacity={0.8}
            className={`mr-1.5 h-9 w-9 items-center justify-center rounded-lg ${
              mostrarOrdem ? "bg-primary-container/20" : "bg-surface-container-high"
            }`}
          >
            <MaterialIcons name="tune" size={20} color={mostrarOrdem ? "#ebb2ff" : "#d4c0d7"} />
          </TouchableOpacity>
        </View>

        {mostrarOrdem && (
          <View className="mt-base flex-row items-center gap-base">
            <Text className="font-body-sm text-body-sm text-on-surface-variant">Ordenar por</Text>
            {(
              [
                ["data", "Data"],
                ["preco", "Menor preço"],
              ] as const
            ).map(([valor, rotulo]) => {
              const ativo = ordem === valor;
              return (
                <TouchableOpacity
                  key={valor}
                  onPress={() => setOrdem(valor)}
                  accessibilityState={{ selected: ativo }}
                  className={`h-8 justify-center rounded-full border px-3 ${
                    ativo ? "border-primary bg-primary/15" : "border-outline-variant/40 bg-surface-container"
                  }`}
                >
                  <Text className={`font-body-sm text-body-sm ${ativo ? "text-primary" : "text-on-surface-variant"}`}>{rotulo}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>

      {/* Filtros rápidos */}
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-base px-margin-mobile py-stack-lg"
        >
          {filtros.map((nome) => {
            const ativo = nome === filtro;
            return (
              <TouchableOpacity
                key={nome}
                onPress={() => setFiltro(nome)}
                activeOpacity={0.8}
                accessibilityState={{ selected: ativo }}
                className={`h-8 justify-center rounded-full px-4 ${
                  ativo ? "bg-primary-container" : "border border-outline-variant/40 bg-surface-container"
                }`}
                style={ativo ? { shadowColor: "#bc13fe", shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, elevation: 6 } : undefined}
              >
                <Text className={`font-label-caps text-label-caps uppercase ${ativo ? "text-white" : "text-on-surface-variant"}`}>{nome}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {carregando ? (
        <View className="items-center gap-2 py-10">
          <ActivityIndicator color="#bc13fe" />
          <Text className="font-body-sm text-body-sm text-on-surface-variant">Carregando eventos…</Text>
        </View>
      ) : erro ? (
        <View className="items-center gap-3 px-margin-mobile py-10">
          <Text className="text-center font-body-md text-body-md text-on-surface">Não foi possível carregar os eventos.</Text>
          <TouchableOpacity onPress={tentarDeNovo} className="rounded-full border border-primary-container px-5 py-2">
            <Text className="font-label-caps text-label-caps uppercase text-primary">Tentar de novo</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={resultados}
          keyExtractor={(evento) => evento.id}
          renderItem={({ item }) => <CardEventoBusca data={item} />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerClassName="gap-stack-md px-margin-mobile"
          contentContainerStyle={{ paddingBottom: espacoNavBar }}
          ListHeaderComponent={
            <View className="flex-row items-baseline justify-between">
              <Text className="font-headline-md text-headline-md text-on-surface">
                {filtrando ? "Resultados" : "Resultados em Destaque"}
              </Text>
              <Text className="font-body-sm text-body-sm text-on-surface-variant">
                {resultados.length === 1 ? "1 evento" : `${resultados.length} eventos`}
              </Text>
            </View>
          }
          ListEmptyComponent={
            <View className="items-center gap-2 py-10">
              <MaterialIcons name="search-off" size={32} color="#9d8ba0" />
              <Text className="text-center font-body-md text-body-md text-on-surface-variant">
                {busca.trim() ? `Nenhum evento encontrado para “${busca.trim()}”.` : "Nenhum evento neste filtro."}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
