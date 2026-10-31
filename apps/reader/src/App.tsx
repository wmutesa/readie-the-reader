import { AppContextProvider } from "@wrider/core";
import { ReaderView } from "@wrider/tool-reader";
import { openWriderDatabase, type Database, type WriderSchema } from "@wrider/storage";
import { useMemo } from "react";
import { Route, Routes } from "react-router";
import { APP_NAME, appContext } from "./app";

function ReaderScreen({ db }: { db: Database<WriderSchema> }) {
  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <h1 className="visually-hidden" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {APP_NAME}
      </h1>
      <ReaderView db={db} />
    </div>
  );
}

export function App() {
  const db = useMemo(() => openWriderDatabase(appContext.appId), []);
  return (
    <AppContextProvider value={appContext}>
      <Routes>
        <Route path="*" element={<ReaderScreen db={db} />} />
      </Routes>
    </AppContextProvider>
  );
}
