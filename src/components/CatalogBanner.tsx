import type { CategoryId } from "@/data/categories";
import { LivingScene, type SceneMotion } from "@/components/LivingScene";

/* Cloth colour, picture and movement for the head of each category. */
const scenes: Record<CategoryId | "all", { cloth: string; ground: string; picture: string; motion: SceneMotion }> = {
  all: { cloth: "ochre", ground: "#0d3238", picture: "all", motion: "row" },
  "tassels-large": { cloth: "coral", ground: "#3a1020", picture: "tassels-large", motion: "row" },
  "tassels-small": { cloth: "ochre", ground: "#0d3238", picture: "tassels-small", motion: "row" },
  "tassel-trim": { cloth: "ochre", ground: "#0d3238", picture: "tassel-trim", motion: "strip" },
  "decorative-tapes": { cloth: "coral", ground: "#3a1020", picture: "decorative-tapes", motion: "strip" },
  fringe: { cloth: "ochre", ground: "#0d3238", picture: "fringe", motion: "strip" },
  "cord-fringe": { cloth: "coral", ground: "#3a1020", picture: "cord-fringe", motion: "strip" },
  cords: { cloth: "ochre", ground: "#0d3238", picture: "cords", motion: "strip" },
  holdbacks: { cloth: "coral", ground: "#3a1020", picture: "holdbacks", motion: "still" },
  home: { cloth: "rose", ground: "#1c3324", picture: "home", motion: "still" },
  samples: { cloth: "coral", ground: "#3a1020", picture: "samples", motion: "still" },
};

export function CatalogBanner({ category, title, body }: { category?: CategoryId; title: string; body: string }) {
  const scene = scenes[category || "all"];
  return <header className={`lv-banner${category === "samples" ? " is-samples" : ""}`} style={{ backgroundColor: scene.ground }}>
    <LivingScene eager layers={[
      { src: `/brand/home/drape-${scene.cloth}-1920.webp?v=2`, srcSet: `/brand/home/drape-${scene.cloth}-960.webp?v=2 960w, /brand/home/drape-${scene.cloth}-1920.webp?v=2 1920w`, sizes: "(max-width: 700px) 180vw, 100vw", motion: "drape", relief: "/brand/home/relief-drape.webp?v=2" },
      { src: `/brand/home/banner-${scene.picture}.webp?v=2`, motion: scene.motion, relief: `/brand/home/relief-banner-${scene.picture}.webp?v=2`, className: scene.motion === "row" ? "lv-row" : scene.motion === "strip" || scene.picture === "samples" ? "lv-piece" : "lv-set" },
    ]} />
    <div className="lv-banner-copy"><h1>{title}</h1><p>{body}</p></div>
  </header>;
}
