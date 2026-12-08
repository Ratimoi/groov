import { Image, Text, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { EventoType } from "../utils/index";
import { cidadeDoLocal, formatarDataCurta, formatarPreco, menorPreco, nomeDoLocal } from "../utils/evento";

// Card horizontal da busca: imagem à esquerda, categoria, título e "Sex, 27 Out • 19h • Local";
// preço (ou "Gratuito") e seta à direita.
export function CardEventoBusca({ data }: { data: EventoType }) {
  const preco = menorPreco(data.lotes);
  const gratuito = preco === 0;
  const local = nomeDoLocal(data) ?? cidadeDoLocal(data);
  const meta = [formatarDataCurta(data.comecaEm), local].filter(Boolean).join(" • ");

  return (
    <TouchableOpacity
      onPress={() => router.push({ pathname: "/detalhes", params: { id: data.id } })}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={`${data.titulo}. ${meta}`}
      className="flex-row items-center gap-gutter rounded-xl border border-outline-variant/30 bg-surface-container p-base"
    >
      <View className="h-20 w-20 overflow-hidden rounded-lg bg-surface-container-lowest">
        {data.imagemUrl ? (
          <Image source={{ uri: data.imagemUrl }} className="h-full w-full" resizeMode="cover" />
        ) : (
          <View className="flex-1 items-center justify-center">
            <MaterialIcons name="event" size={28} color="#504254" />
          </View>
        )}
      </View>

      <View className="min-w-0 flex-1">
        {!!data.categoria?.nome && (
          <View className="mb-1 self-start rounded-full border border-secondary-container/30 bg-secondary-container/10 px-2 py-0.5">
            <Text className="font-label-caps text-label-caps uppercase text-secondary-container">{data.categoria.nome}</Text>
          </View>
        )}
        <Text numberOfLines={1} className="font-headline-md text-body-lg text-on-surface">
          {data.titulo}
        </Text>
        <Text numberOfLines={1} className="mt-0.5 font-body-sm text-body-sm text-on-surface-variant">
          {meta}
        </Text>
      </View>

      <View className="items-end justify-between self-stretch py-1 pl-base">
        <Text className={`font-headline-md text-body-sm ${gratuito ? "text-secondary-container" : "text-on-surface"}`}>
          {preco === null ? "" : gratuito ? "Gratuito" : formatarPreco(preco)}
        </Text>
        <MaterialIcons name="chevron-right" size={22} color="#d4c0d7" />
      </View>
    </TouchableOpacity>
  );
}
