import { Pressable, Text, View } from "react-native";
import { FontAwesome6, MaterialIcons } from "@expo/vector-icons";

export const METODOS = [
  { id: "PIX", rotulo: "Pix", detalhe: "Aprovação imediata", icone: "pix" },
  { id: "CREDITO", rotulo: "Cartão de Crédito", detalhe: "Em até 10x sem juros", icone: "credit-card" },
  { id: "GPAY", rotulo: "Google Pay", detalhe: "Pague com o Google", icone: "google-pay" },
] as const;

export type MetodoId = (typeof METODOS)[number]["id"];

export const rotuloDoMetodo = (id: MetodoId) => METODOS.find((item) => item.id === id)?.rotulo;

function OpcaoPagamento({
  metodo,
  ativo,
  onPress,
}: {
  metodo: (typeof METODOS)[number];
  ativo: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: ativo }}
      accessibilityLabel={metodo.rotulo}
      className={`flex-row items-center justify-between p-4 rounded-xl ${
        ativo ? "bg-[#0d0c0c] border-2 border-primary-container/40" : "bg-surface-container border-2 border-transparent"
      }`}
      style={ativo ? { shadowColor: "#000", shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 4 }, elevation: 3 } : undefined}
    >
      <View className="flex-row items-center gap-[14px] flex-1">
        <View className="h-10 w-10 items-center justify-center bg-primary-container/10 rounded-lg">
          {/* O MaterialIcons não tem Google Pay; o FontAwesome6 tem a logo no estilo "brand". */}
          {metodo.icone === "google-pay" ? (
            <FontAwesome6 name="google-pay" brand size={20} color="#ebb2ff" />
          ) : (
            <MaterialIcons name={metodo.icone} size={20} color="#ebb2ff" />
          )}
        </View>
        <View className="flex-1 gap-1">
          <Text className="font-headline-md text-[16px] text-white">{metodo.rotulo}</Text>
          <Text className="font-body-md text-[13px] text-on-surface-variant">{metodo.detalhe}</Text>
        </View>
      </View>
      <View
        className={`h-[22px] w-[22px] rounded-full border-2 items-center justify-center ${
          ativo ? "bg-primary-container border-primary-container" : "border-white/[0.12]"
        }`}
      >
        {ativo && <MaterialIcons name="check" size={14} color="#ffffff" />}
      </View>
    </Pressable>
  );
}

// Título + lista de métodos (Pix, cartão, Google Pay). O pagamento é simulado: o método só aparece
// na tela de confirmação, não vai para a API.
export function SeletorPagamento({ metodo, onChange }: { metodo: MetodoId; onChange: (metodo: MetodoId) => void }) {
  return (
    <>
      <View className="gap-[6px]">
        <Text className="font-headline-md text-[18px] text-white">Selecione o método de pagamento</Text>
        <Text className="font-body-md text-[14px] text-on-surface-variant">
          Todas as transações são seguras e criptografadas.
        </Text>
      </View>

      <View className="gap-6" accessibilityRole="radiogroup">
        {METODOS.map((item) => (
          <OpcaoPagamento key={item.id} metodo={item} ativo={item.id === metodo} onPress={() => onChange(item.id)} />
        ))}
      </View>
    </>
  );
}
