import { AppContextProvider } from "@readie/core";
import { ReaderView } from "@readie/tool-reader";
import { openReadieDatabase, type Database, type ReadieSchema } from "@readie/storage";
import { useMemo } from "react";
import { Route, Routes } from "react-router";
import { APP_NAME, appContext } from "./appConfig";

function ReaderScreen({ db }: { db: Database<ReadieSchema> }) {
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
  const db = useMemo(() => openReadieDatabase(appContext.appId), []);
  return (
    <AppContextProvider value={appContext}>
      <Routes>
        <Route path="*" element={<ReaderScreen db={db} />} />
      </Routes>
    </AppContextProvider>
  );
}
