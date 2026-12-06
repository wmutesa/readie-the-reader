import { AppContextProvider } from "@readie/core";
import { ReaderView } from "@readie/tool-reader";
import { openWebLibrary } from "@readie/storage";
import { useEffect, useState } from "react";
import { Route, Routes } from "react-router";
import { APP_NAME, appContext } from "./appConfig";

function ReaderScreen() {
  const [library, setLibrary] = useState<Awaited<ReturnType<typeof openWebLibrary>>>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let active: Awaited<ReturnType<typeof openWebLibrary>> | undefined;
    void openWebLibrary(appContext.appId).then((result) => {
      if (cancelled) result.db.close();
      else {
        active = result;
        setLibrary(result);
      }
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      active?.db.close();
    };
  }, []);
  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <h1 className="visually-hidden" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {APP_NAME}
      </h1>
      {library ? <ReaderView db={library.db} temporary={library.temporary} /> : (
        <p role={failed ? "alert" : "status"} style={{ margin: "auto", padding: "1rem" }}>
          {failed ? "Readie couldn’t start temporary storage. Reload the page to try again." : "Opening Readie…"}
        </p>
      )}
    </div>
  );
}

export function App() {
  return (
    <AppContextProvider value={appContext}>
      <Routes>
        <Route path="*" element={<ReaderScreen />} />
      </Routes>
    </AppContextProvider>
  );
}
