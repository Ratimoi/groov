import { useCallback, useEffect, useState } from "react";
import { Linking } from "react-native";
import * as Location from "expo-location";
import type { Coordenadas } from "../utils/mapa";

export type SituacaoLocalizacao = "buscando" | "ok" | "negada" | "indisponivel";

// Posição atual da pessoa, atualizada enquanto ela anda (a cada ~25 m).
export function useLocalizacao() {
  const [posicao, setPosicao] = useState<Coordenadas | null>(null);
  const [situacao, setSituacao] = useState<SituacaoLocalizacao>("buscando");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let cancelado = false;
    let assinatura: Location.LocationSubscription | null = null;

    const atualizar = (local: Location.LocationObject) => {
      if (cancelado) return;
      setPosicao({ lat: local.coords.latitude, lng: local.coords.longitude });
      setSituacao("ok");
    };

    async function iniciar() {
      setSituacao("buscando");
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (cancelado) return;
        if (status !== "granted") {
          setSituacao("negada");
          return;
        }
        // A última posição conhecida aparece na hora; a precisa chega logo depois pelo watch.
        const ultima = await Location.getLastKnownPositionAsync();
        if (ultima) atualizar(ultima);

        const nova = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 25 },
          atualizar,
        );
        if (cancelado) nova.remove();
        else assinatura = nova;
      } catch (error) {
        // Ex.: GPS desligado no aparelho.
        console.error("Erro ao obter localização:", error);
        if (!cancelado) setSituacao("indisponivel");
      }
    }

    iniciar();
    return () => {
      cancelado = true;
      assinatura?.remove();
    };
  }, [tentativa]);

  // Se a pessoa negou de vez, o sistema não pergunta mais: abre as configurações do app.
  const tentarDeNovo = useCallback(async () => {
    const atual = await Location.getForegroundPermissionsAsync();
    if (atual.status !== "granted" && !atual.canAskAgain) {
      Linking.openSettings();
      return;
    }
    setTentativa((valor) => valor + 1);
  }, []);

  return { posicao, situacao, tentarDeNovo };
}
