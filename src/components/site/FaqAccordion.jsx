import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { FAQ_ITEMS } from "@/lib/faq";

export default function FaqAccordion({ items = FAQ_ITEMS }) {
  return (
    <Accordion type="single" collapsible className="w-full divide-y divide-border rounded-2xl border border-border bg-card px-6">
      {items.map((item, i) => (
        <AccordionItem key={item.q} value={`item-${i}`} className="border-0">
          <AccordionTrigger className="py-5 text-left font-display text-[15px] font-medium hover:no-underline">
            {item.q}
          </AccordionTrigger>
          <AccordionContent className="pb-5 pr-6 text-sm leading-relaxed text-muted-foreground">
            {item.a}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}