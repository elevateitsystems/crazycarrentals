import PageHeader from "@/components/PageHeader";
import ContactSection from "../about/components/ContactSection";

export default function ContactPage() {
  return (
    <>
      <PageHeader
        badge="Contact"
        title="Contact"
        highlight="Us"
        description="Questions about a rental or an accident replacement? Call, email or send us a message."
      />
      <ContactSection />
    </>
  );
}
