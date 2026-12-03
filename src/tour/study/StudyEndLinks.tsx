import { sceneAddress } from "../device/sceneMessages";
import { useTourText } from "../i18n/TourLanguage";

export default function StudyEndLinks() {
  const { common } = useTourText();
  return (
    <div className="tour-share-actions">
      <a
        className="button primary"
        href={sceneAddress("find", false, false)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {common.tryDemo}
      </a>
      <a
        className="button secondary"
        href="/tour"
        target="_blank"
        rel="noopener noreferrer"
      >
        {common.openPitch}
      </a>
    </div>
  );
}
