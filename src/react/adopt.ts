// Adoption: a container's element children become particles without a
// wrapper each. It only decides which children to attach and when; the
// attaching itself is `attachParticle`'s.

import {
  attachParticle,
  PARTICLE_ATTRIBUTE,
  type AttachOptions,
  type Attachment,
} from "./attach.js";

/**
 * Attaches each element child of `container` as a particle with `options`,
 * one level deep, and keeps doing so as children are added or removed. Each
 * adopted element is moved itself. A child that is, or contains, an element
 * already attached is skipped and keeps its own settings.
 *
 * Call it from an effect, never during render. Returns a cleanup that
 * detaches every adopted child and stops watching.
 */
export function adoptChildren(
  container: HTMLElement,
  options: AttachOptions = {},
): () => void {
  const adopted = new Map<Element, Attachment>();

  function adopt(child: Element) {
    if (!(child instanceof HTMLElement) || adopted.has(child)) return;
    if (isOrHoldsParticle(child)) return;
    adopted.set(child, attachParticle(child, options));
  }

  for (const child of container.children) adopt(child);

  return () => {
    for (const attachment of adopted.values()) attachment.detach();
    adopted.clear();
  };
}

function isOrHoldsParticle(element: Element): boolean {
  const selector = `[${PARTICLE_ATTRIBUTE}]`;
  return element.matches(selector) || element.querySelector(selector) !== null;
}
