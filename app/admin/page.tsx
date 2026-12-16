import AdminClient from "./admin-client";
import AdminTestingPanel from "./testing-panel";
import AdminEditorTab from "./editor-tab";
import AdminArtistsTab from "./artists-tab";
import AdminIntakeTab from "./intake-tab";

export default function AdminPage() {
  return <><AdminClient /><AdminEditorTab /><AdminArtistsTab /><AdminIntakeTab /><AdminTestingPanel /></>;
}
