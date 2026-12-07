import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useUser } from "@/contexts/UserContext";
import { api, ApiError } from "../utils/api";
import type { EnderecoType } from "../utils/EnderecoType";
import { CampoTexto as Campo } from "./CampoTexto";

type Props = { valor: EnderecoType | null; onChange: (endereco: EnderecoType | null) => void };

const MAX_SUGESTOES = 6;
const semAcento = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Onde o evento acontece: escolhe um local já cadastrado ou cadastra um novo (nome, cidade e a posição no mapa).
export function SeletorEndereco({ valor, onChange }: Props) {
  const { token } = useUser();
  const [locais, setLocais] = useState<EnderecoType[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);

  const [nome, setNome] = useState("");
  const [cidade, setCidade] = useState("");
  const [logradouro, setLogradouro] = useState("");
  const [numero, setNumero] = useState("");
  const [bairro, setBairro] = useState("");
  const [estado, setEstado] = useState("");
  const [coordenadas, setCoordenadas] = useState<{ latitude: number; longitude: number } | null>(null);
  const [localizando, setLocalizando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    let cancelado = false;
    api<EnderecoType[]>("/enderecos")
      .then((dados) => {
        if (!cancelado) setLocais(dados);
      })
      .catch((error) => console.error("Erro ao buscar locais:", error))
      .finally(() => {
        if (!cancelado) setCarregando(false);
      });
    return () => {
      cancelado = true;
    };
  }, []);

  const sugestoes = useMemo(() => {
    const termo = semAcento(busca.trim());
    const lista = termo
      ? locais.filter((local) => semAcento([local.nome, local.cidade, local.bairro].filter(Boolean).join(" ")).includes(termo))
      : locais;
    return lista.slice(0, MAX_SUGESTOES);
  }, [locais, busca]);

  async function usarMinhaLocalizacao() {
    setErro("");
    setLocalizando(true);
    try {
      const permissao = await Location.requestForegroundPermissionsAsync();
      if (permissao.status !== "granted") return setErro("Sem permissão de localização. Use “Localizar pelo endereço” ou libere nas configurações.");
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoordenadas({ latitude: coords.latitude, longitude: coords.longitude });
      // Aproveita para preencher o que estiver vazio.
      const [lugar] = await Location.reverseGeocodeAsync(coords).catch(() => []);
      if (lugar) {
        if (!cidade.trim() && lugar.city) setCidade(lugar.city);
        if (!estado.trim() && lugar.region) setEstado(lugar.region);
        if (!logradouro.trim() && lugar.street) setLogradouro(lugar.street);
        if (!bairro.trim() && lugar.district) setBairro(lugar.district);
        if (!numero.trim() && lugar.streetNumber) setNumero(lugar.streetNumber);
      }
    } catch {
      setErro("Não foi possível obter a sua localização. Tente “Localizar pelo endereço”.");
    } finally {
      setLocalizando(false);
    }
  }

  async function localizarPeloEndereco() {
    setErro("");
    if (!cidade.trim()) return setErro("Informe a cidade para localizar o endereço.");
    setLocalizando(true);
    try {
      const consulta = [`${logradouro} ${numero}`.trim(), bairro, cidade, estado, "Brasil"].filter((parte) => parte.trim()).join(", ");
      const [achado] = await Location.geocodeAsync(consulta);
      if (!achado) return setErro("Não encontrei esse endereço. Confira os dados ou use a sua localização atual.");
      setCoordenadas({ latitude: achado.latitude, longitude: achado.longitude });
    } catch {
      setErro("Não foi possível localizar o endereço agora. Tente de novo ou use a sua localização atual.");
    } finally {
      setLocalizando(false);
    }
  }

  async function salvarNovo() {
    if (!nome.trim()) return setErro("Dê um nome ao local (ex.: Arena Pulse).");
    if (!cidade.trim()) return setErro("Informe a cidade do local.");
    if (!coordenadas) return setErro("Marque a posição no mapa: use a sua localização ou localize pelo endereço.");
    setSalvando(true);
    setErro("");
    try {
      const criado = await api<EnderecoType>("/enderecos", {
        token,
        method: "POST",
        body: {
          nome: nome.trim(),
          cidade: cidade.trim(),
          latitude: coordenadas.latitude,
          longitude: coordenadas.longitude,
          ...(logradouro.trim() ? { logradouro: logradouro.trim() } : {}),
          ...(numero.trim() ? { numero: numero.trim() } : {}),
          ...(bairro.trim() ? { bairro: bairro.trim() } : {}),
          ...(estado.trim() ? { estado: estado.trim() } : {}),
        },
      });
      setLocais((atual) => [criado, ...atual]);
      onChange(criado);
      setNovo(false);
    } catch (error) {
      setErro(error instanceof ApiError ? error.message : "Não foi possível salvar o local. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  if (valor) {
    return (
      <View className="gap-2">
        <Text className="font-body-sm text-body-sm text-on-surface">Local *</Text>
        <View className="flex-row items-center gap-3 bg-surface-container-low border border-primary-container/60 rounded-xl p-4">
          <MaterialIcons name="place" size={22} color="#ebb2ff" />
          <View className="flex-1">
            <Text className="font-body-md text-body-md font-bold text-white" numberOfLines={1}>
              {valor.nome}
            </Text>
            <Text className="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={1}>
              {[valor.bairro, valor.cidade].filter(Boolean).join(" • ")}
            </Text>
          </View>
          <TouchableOpacity onPress={() => onChange(null)}>
            <Text className="font-label-caps text-label-caps text-primary uppercase">Trocar</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (novo) {
    return (
      <View className="gap-4 bg-surface-container-low border border-white/10 rounded-xl p-4">
        <Text className="font-body-md text-body-md font-bold text-white">Novo local</Text>
        <Campo rotulo="Nome do local *" valor={nome} onChange={setNome} placeholder="Ex.: Arena Pulse" />
        <Campo rotulo="Cidade *" valor={cidade} onChange={setCidade} placeholder="Ex.: Pelotas" />
        <Campo rotulo="Rua" valor={logradouro} onChange={setLogradouro} />
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Campo rotulo="Número" valor={numero} onChange={setNumero} />
          </View>
          <View className="flex-[2]">
            <Campo rotulo="Bairro" valor={bairro} onChange={setBairro} />
          </View>
        </View>
        <Campo rotulo="Estado" valor={estado} onChange={setEstado} placeholder="Ex.: RS" />

        <Text className="font-body-sm text-body-sm text-on-surface">Posição no mapa *</Text>
        <View className="flex-row gap-3">
          <TouchableOpacity
            onPress={usarMinhaLocalizacao}
            disabled={localizando}
            className="flex-1 flex-row items-center justify-center gap-2 py-3 rounded-xl border border-primary-container/60 bg-primary-container/10"
            style={{ opacity: localizando ? 0.5 : 1 }}
          >
            <MaterialIcons name="my-location" size={18} color="#ebb2ff" />
            <Text className="font-label-caps text-[11px] text-primary uppercase">Onde estou</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={localizarPeloEndereco}
            disabled={localizando}
            className="flex-1 flex-row items-center justify-center gap-2 py-3 rounded-xl border border-primary-container/60 bg-primary-container/10"
            style={{ opacity: localizando ? 0.5 : 1 }}
          >
            <MaterialIcons name="search" size={18} color="#ebb2ff" />
            <Text className="font-label-caps text-[11px] text-primary uppercase">Pelo endereço</Text>
          </TouchableOpacity>
        </View>
        {localizando && <ActivityIndicator color="#bc13fe" />}
        {coordenadas && !localizando && (
          <Text className="font-body-sm text-body-sm text-on-surface-variant">
            Posição marcada: {coordenadas.latitude.toFixed(5)}, {coordenadas.longitude.toFixed(5)}
          </Text>
        )}

        {!!erro && <Text className="font-body-sm text-body-sm text-error text-center">{erro}</Text>}

        <TouchableOpacity
          onPress={salvarNovo}
          disabled={salvando}
          className="bg-primary-container rounded-xl py-3.5 items-center"
          style={{ opacity: salvando ? 0.5 : 1 }}
        >
          {salvando ? <ActivityIndicator color="#ffffff" /> : <Text className="font-label-caps text-label-caps text-white uppercase">Salvar local</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setNovo(false);
            setErro("");
          }}
          className="items-center py-1"
        >
          <Text className="font-label-caps text-label-caps text-on-surface-variant uppercase">Voltar à lista</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View className="gap-3">
      <Campo rotulo="Local *" valor={busca} onChange={setBusca} placeholder="Buscar por nome, bairro ou cidade" />
      {carregando && <ActivityIndicator color="#bc13fe" />}
      {!carregando && sugestoes.length === 0 && (
        <Text className="font-body-sm text-body-sm text-on-surface-variant">Nenhum local encontrado. Cadastre um novo abaixo.</Text>
      )}
      {sugestoes.map((local) => (
        <TouchableOpacity
          key={local.id}
          onPress={() => onChange(local)}
          activeOpacity={0.8}
          className="flex-row items-center gap-3 bg-surface-container-low border border-white/10 rounded-xl p-3"
        >
          <MaterialIcons name="place" size={20} color="#ebb2ff" />
          <View className="flex-1">
            <Text className="font-body-md text-body-md text-white" numberOfLines={1}>
              {local.nome}
            </Text>
            <Text className="font-body-sm text-body-sm text-on-surface-variant" numberOfLines={1}>
              {[local.bairro, local.cidade].filter(Boolean).join(" • ")}
            </Text>
          </View>
        </TouchableOpacity>
      ))}
      <TouchableOpacity
        onPress={() => {
          setNovo(true);
          setErro("");
        }}
        activeOpacity={0.8}
        className="flex-row items-center justify-center gap-2 py-3 rounded-xl border border-primary-container/60 bg-primary-container/10"
      >
        <MaterialIcons name="add-location-alt" size={20} color="#ebb2ff" />
        <Text className="font-label-caps text-label-caps text-primary uppercase">Cadastrar novo local</Text>
      </TouchableOpacity>
    </View>
  );
}
