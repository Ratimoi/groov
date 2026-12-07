import type { Coordenadas } from "../utils/mapa";

// Página Leaflet que roda dentro do WebView (mesma base do protótipo web: Leaflet + OpenStreetMap).
// O app manda comandos com injectJavaScript chamando window.groov.*; a página responde com
// window.ReactNativeWebView.postMessage: {tipo:"pronto"}, {tipo:"pin", id}, {tipo:"mapa"} ou {tipo:"erro"}.
// Tiles do OpenStreetMap (sem chave de API), escurecidos por filtro CSS para combinar com o tema do Groov.
export function criarHtmlMapa(centro: Coordenadas, zoom = 13): string {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>
  html, body, #mapa { margin: 0; padding: 0; width: 100%; height: 100%; background: #0a0a0f; }
  .leaflet-container { background: #0a0a0f; font-family: -apple-system, Roboto, "Segoe UI", sans-serif; }
  /* Só os tiles são escurecidos; pins e rota ficam com as cores originais. */
  .leaflet-tile-pane { filter: invert(1) hue-rotate(200deg) brightness(0.85) contrast(0.9) saturate(0.6); }
  .leaflet-control-attribution { background: rgba(0,0,0,.55) !important; color: #9d8ba0 !important; font-size: 9px !important; }

  .pin { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%);
         display: flex; flex-direction: column; align-items: center; white-space: nowrap; }
  .pin .rotulo { padding: 4px 10px; border-radius: 999px; background: rgba(0,0,0,.85);
                 border: 1px solid #00f0ff; color: #fff; font-size: 12px; font-weight: 600;
                 box-shadow: 0 2px 8px rgba(0,0,0,.5); }
  .pin .ponta { width: 8px; height: 8px; transform: rotate(45deg); background: #12121a;
                border-right: 1px solid #00f0ff; border-bottom: 1px solid #00f0ff; margin-top: -5px; }
  .pin.pago .rotulo, .pin.pago .ponta { border-color: #a855f7; }
  .pin.ativo .rotulo { background: #bc13fe; border-color: #a855f7; font-size: 14px; padding: 6px 12px;
                       box-shadow: 0 0 16px rgba(188,19,254,.6); }
  .pin.ativo .ponta { background: #bc13fe; border-color: #bc13fe; width: 10px; height: 10px; margin-top: -6px; }

  .voce { position: absolute; width: 14px; height: 14px; transform: translate(-50%, -50%); border-radius: 50%;
          background: #00eefa; border: 3px solid #fff; box-shadow: 0 0 0 8px rgba(0,238,250,.22); }
  .busca { position: absolute; width: 12px; height: 12px; transform: translate(-50%, -50%); border-radius: 50%;
           background: #fff; border: 3px solid #bc13fe; }
</style>
</head>
<body>
<div id="mapa"></div>
<script>
  function enviar(mensagem) {
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(mensagem));
  }

  if (!window.L) {
    // Sem internet o Leaflet nem carrega.
    enviar({ tipo: "erro" });
  } else {
    var mapa = L.map("mapa", { zoomControl: false }).setView([${centro.lat}, ${centro.lng}], ${zoom});
    mapa.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(mapa);

    var camadaPins = L.layerGroup().addTo(mapa);
    var marcadorVoce = null;
    var marcadorBusca = null;
    var linhaRota = null;

    function escapar(texto) {
      return String(texto).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }

    function icone(html) {
      return L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0], html: html });
    }

    window.groov = {
      // pins: [{ id, lat, lng, rotulo, gratuito }]
      setPins: function (pins, ativoId) {
        camadaPins.clearLayers();
        pins.forEach(function (pin) {
          var ativo = pin.id === ativoId;
          var classe = "pin" + (pin.gratuito ? "" : " pago") + (ativo ? " ativo" : "");
          var html = '<div class="' + classe + '"><span class="rotulo">' + escapar(pin.rotulo) +
                     '</span><span class="ponta"></span></div>';
          L.marker([pin.lat, pin.lng], { icon: icone(html), zIndexOffset: ativo ? 1000 : 0 })
            .on("click", function () { enviar({ tipo: "pin", id: pin.id }); })
            .addTo(camadaPins);
        });
      },

      setUsuario: function (lat, lng) {
        if (marcadorVoce) { marcadorVoce.setLatLng([lat, lng]); return; }
        marcadorVoce = L.marker([lat, lng], { icon: icone('<div class="voce"></div>'), interactive: false, zIndexOffset: 2000 })
          .addTo(mapa);
      },

      setBusca: function (lat, lng) {
        if (marcadorBusca) { marcadorBusca.setLatLng([lat, lng]); return; }
        marcadorBusca = L.marker([lat, lng], { icon: icone('<div class="busca"></div>'), interactive: false }).addTo(mapa);
      },

      centralizar: function (lat, lng, zoom) {
        mapa.flyTo([lat, lng], zoom || mapa.getZoom(), { duration: 0.6 });
      },

      // Enquadra vários pontos deixando livre a parte de baixo (card + barra de navegação).
      ajustar: function (pontos, folgaInferior) {
        if (!pontos.length) return;
        if (pontos.length === 1) { mapa.flyTo(pontos[0], 15, { duration: 0.6 }); return; }
        mapa.flyToBounds(L.latLngBounds(pontos), {
          paddingTopLeft: [40, 150], paddingBottomRight: [40, folgaInferior || 120], maxZoom: 16, duration: 0.6,
        });
      },

      setRota: function (pontos, folgaInferior) {
        if (linhaRota) { mapa.removeLayer(linhaRota); linhaRota = null; }
        if (!pontos || !pontos.length) return;
        linhaRota = L.polyline(pontos, { color: "#bc13fe", weight: 5, opacity: 0.85 }).addTo(mapa);
        mapa.fitBounds(linhaRota.getBounds(), { paddingTopLeft: [40, 150], paddingBottomRight: [40, folgaInferior || 120] });
      },
    };

    // Toque fora dos pins fecha o card.
    mapa.on("click", function () { enviar({ tipo: "mapa" }); });
    enviar({ tipo: "pronto" });
  }
</script>
</body>
</html>`;
}
