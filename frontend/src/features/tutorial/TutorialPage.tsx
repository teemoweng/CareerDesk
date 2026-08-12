import { useLocalizer } from "../../i18n/useLocalizer";

export function TutorialPage() {
  const l = useLocalizer();

  return (
    <section className="card p-6 md:p-8">
      <h2 className="text-lg font-semibold">{l("产品重构", "Product rebuild")}</h2>
    </section>
  );
}
