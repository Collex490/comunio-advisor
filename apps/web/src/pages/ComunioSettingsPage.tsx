import { useComunioData } from "../comunio/ComunioDataContext";
import { ComunioSessionPanel } from "../components/ComunioSessionPanel";
import { ComunioSyncPanel } from "../components/ComunioSyncPanel";
import { PageIntro } from "../components/States";

export function ComunioSettingsPage() {
  const { data, refresh } = useComunioData();
  return <>
    <PageIntro eyebrow="Sichere lokale Verwaltung" title="Comunio-Verbindung">Sessiondaten werden niemals angezeigt; externe Comunio-Zugriffe bleiben GET-only.</PageIntro>
    <div className="settings-grid"><ComunioSessionPanel initialStatus={data?.sessionStatus?.status} onChanged={refresh} /><ComunioSyncPanel initialRun={data?.syncStatus?.run} onSynchronized={refresh} /></div>
  </>;
}
