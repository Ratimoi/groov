import { Tabs } from "expo-router";
import { NavBar } from "../../components/NavBar";

// Só as seções principais são abas. Elas continuam montadas ao trocar de aba,
// então guardam rolagem e busca digitada; o resto do app entra por cima pelo Stack.
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <NavBar />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="busca" />
      <Tabs.Screen name="grupos" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
