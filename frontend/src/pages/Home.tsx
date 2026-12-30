import { lazy, Suspense, useState } from "react";
import { AdSlot } from "../components/AdSlot";
import { FirstTown } from "../components/FirstTown";
import { CityPage } from "../components/home/CityPage";
import { TownHome } from "../components/home/TownHome";
import { OnApproach } from "../components/home/parts";
import { WelcomeTour } from "../components/WelcomeTour";
import { askForTown, useOoru } from "../ooru";
import { useTitle } from "../util";

const FeedbackForm = lazy(() => import("./Feedback").then((m) => ({ default: m.FeedbackForm })));

/** Cities with a home page made for them. Every other town, also one added later, gets the same town home page. */
const OWN_HOME = new Set(["bengaluru", "hyderabad", "vijayawada", "visakhapatnam", "gurugram"]);

export function Home() {
  const { town } = useOoru();
  useTitle("");
  const [firstTime] = useState(askForTown);
  return (
    <>
      {firstTime ? <FirstTown /> : <WelcomeTour />}
      {OWN_HOME.has(town.slug) ? <CityPage /> : <TownHome key={town.slug} />}
      <section className="wrap pt-10" aria-label="Feedback">
        <OnApproach soon="feedback-soon" className="min-h-56"><Suspense fallback={<div className="min-h-56" />}><FeedbackForm compact /></Suspense></OnApproach>
      </section>
      <div className="wrap"><AdSlot placement="home" /></div>
    </>
  );
}
