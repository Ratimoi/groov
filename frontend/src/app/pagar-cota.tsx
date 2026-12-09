import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useCarrinho } from "@/contexts/CarrinhoContext";
import { useUser } from "@/contexts/UserContext";
import { SeletorPagamento, rotuloDoMetodo, type MetodoId } from "../components/SeletorPagamento";
import { useEspacoInferior } from "../hooks/useEspacoNavBar";
import { api, ApiError } from "../utils/api";
import type { CompraGrupoApi } from "../utils/compras";
import { arredondar, formatarDesconto, formatarReais, TAXA_SERVICO } from "../utils/lote";

// Altura do rodapé com o botão de pagar, para o fim da lista não ficar atrás dele.
const ALTURA_RODAPE = 96;

// Mesma conta do backend: preço do lote com desconto de grupo + taxa de serviço sobre a cota.
function calcularCota(lote: CompraGrupoApi["lote"]) {
  const preco = arredondar(Number(lote.preco));
  const cota = arredondar(preco * (1 - Number(lote.descontoGrupo ?? 0)));
  const taxa = arredondar(cota * TAXA_SERVICO);
  return { preco, desconto: arredondar(cota - preco), taxa, total: arredondar(cota + taxa) };
}

// Pagamento da cota de um membro numa compra em grupo criada por outra pessoa: revisa o valor,
// escolhe o método (simulado, só aparece na confirmação) e paga.
export default function PagarCota() {
  const { compraId, nomeGrupo } = useLocalSearchParams<{ compraId: string; nomeGrupo?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const espacoInferior = useEspacoInferior();
  const { token } = useUser();
  const { definirResultado } = useCarrinho();
  const [compra, setCompra] = useState<CompraGrupoApi | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);
  const [metodo, setMetodo] = useState<MetodoId>("PIX");
  const [processando, setProcessando] = useState(false);

  const voltar = () => (router.canGoBack() ? router.back() : router.replace("/grupos"));

  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let cancelado = false;
    api<CompraGrupoApi>(`/grupos/compras/${compraId}`, { token })
      .then((dados) => {
        if (!cancelado) setCompra(dados);
      })
      .catch((error) => {
        console.error("Erro ao carregar compra em grupo:", error);
        if (!cancelado) setErro(true);
      })
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    return () => {
      cancelado = true;
    };
  }, [compraId, token, tentativa]);

  const tentarDeNovo = () => {
    setCarregando(true);
    setErro(false);
    setTentativa((valor) => valor + 1);
  };

  const pagar = async () => {
    if (!compra) return;
    setProcessando(true);
    try {
      const atualizada = await api<CompraGrupoApi>(`/grupos/compras/${compra.id}/pagar`, { method: "POST", token });
      definirResultado({ pedidos: [], compraGrupo: atualizada, nomeGrupo, metodo: rotuloDoMetodo(metodo) });
      router.replace("/pagamento-confirmado");
    } catch (error) {
      Alert.alert("Não foi possível pagar", error instanceof ApiError ? error.message : "Tente de novo.");
    } finally {
      setProcessando(false);
    }
  };

  const valores = compra ? calcularCota(compra.lote) : null;
  const podePagar = !!compra && !processando;

  return (
    <View className="flex-1 bg-background">
      <View
        className="flex-row items-center gap-3 px-5 pb-4 bg-background/80 border-b border-white/[0.12]"
        style={{ paddingTop: insets.top + 16 }}
      >
        <TouchableOpacity onPress={voltar} accessibilityLabel="Voltar" hitSlop={10}>
          <MaterialIcons name="arrow-back" size={24} color="#ffffff" />
        </TouchableOpacity>
        <Text className="font-headline-md text-[18px] text-white">Pagar minha cota</Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: espacoInferior + ALTURA_RODAPE, gap: 24 }}
        showsVerticalScrollIndicator={false}
      >
        {carregando && <ActivityIndicator color="#bc13fe" className="my-10" />}

        {erro && !carregando && (
          <View className="items-center gap-3 py-10">
            <Text className="font-body-md text-[15px] text-on-surface text-center">Não foi possível carregar o pedido.</Text>
            <TouchableOpacity onPress={tentarDeNovo} className="px-5 py-2 rounded-full border border-primary-container">
              <Text className="font-label-caps text-label-caps text-primary uppercase">Tentar de novo</Text>
            </TouchableOpacity>
          </View>
        )}

        {!carregando && !erro && compra && valores && (
          <>
            <View className="bg-surface-container-low border border-white/[0.12] rounded-xl p-4 gap-3">
              <View className="gap-1">
                <Text className="font-headline-md text-[14px] text-white/50 uppercase" style={{ letterSpacing: 0.5 }}>
                  Sua cota
                </Text>
                <Text className="font-headline-md text-[16px] text-white" numberOfLines={1}>
                  {compra.lote.evento.titulo}
                </Text>
                {!!nomeGrupo && (
                  <View className="flex-row items-center gap-1">
                    <MaterialIcons name="group" size={14} color="#ebb2ff" />
                    <Text className="shrink font-body-md text-[13px] text-primary" numberOfLines={1}>
                      {nomeGrupo}
                    </Text>
                  </View>
                )}
              </View>
              <View className="flex-row justify-between items-start gap-3">
                <Text className="flex-1 font-body-md text-[15px] text-white">{compra.lote.nome} · Pacote de grupo</Text>
                <Text className="font-headline-md text-[15px] text-white">{formatarReais(valores.preco)}</Text>
              </View>
              <View className="flex-row justify-between items-start gap-3">
                <Text className="flex-1 font-body-md text-[14px] text-secondary-container">
                  Desconto de grupo ({Math.round(Number(compra.lote.descontoGrupo ?? 0) * 100)}%)
                </Text>
                <Text className="font-headline-md text-[14px] text-secondary-container">{formatarDesconto(valores.desconto)}</Text>
              </View>
              <View className="flex-row justify-between items-start gap-3">
                <Text className="flex-1 font-body-md text-[15px] text-white">Taxas de Serviço</Text>
                <Text className="font-headline-md text-[15px] text-white">{formatarReais(valores.taxa)}</Text>
              </View>
              <View className="border-t border-white/[0.12]" />
              <View className="flex-row justify-between items-center">
                <Text className="font-headline-md text-[16px] text-white">Total a pagar</Text>
                <Text className="font-display-lg text-[20px] text-white">{formatarReais(valores.total)}</Text>
              </View>
            </View>

            <SeletorPagamento metodo={metodo} onChange={setMetodo} />
          </>
        )}
      </ScrollView>

      <View className="absolute inset-x-0 px-6 py-4 bg-background/95 z-50" style={{ bottom: insets.bottom + 12 }}>
        <TouchableOpacity
          activeOpacity={0.8}
          disabled={!podePagar}
          onPress={pagar}
          accessibilityRole="button"
          accessibilityLabel="Pagar minha cota"
          className="rounded-xl overflow-hidden"
          style={{ opacity: podePagar ? 1 : 0.5, shadowColor: "#bc13fe", shadowOpacity: 0.4, shadowRadius: 8, elevation: podePagar ? 8 : 0 }}
        >
          <LinearGradient
            colors={["#00eefa", "#bc13fe"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            className="items-center justify-center px-5 py-[14px]"
          >
            {processando ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text className="font-headline-md text-[16px] leading-5 text-white">Pagar minha cota</Text>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}
