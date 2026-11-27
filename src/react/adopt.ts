// Adoption: a container's element children become particles without a
// wrapper each. It only decides which children to attach and when; the
// attaching itself is `attachParticle`'s.

import type { Particle } from "decaf-physics";
import {
  attachParticle,
  PARTICLE_ATTRIBUTE,
  type AttachOptions,
  type Attachment,
} from "./attach.js";
import { ATTRACTOR_ATTRIBUTE } from "./attach-attractor.js";

/** What `adoptChildren` returns: call it to stop adopting. */
export type Adoption = {
  /**
   * Detaches every adopted child and stops watching for more. Children it
   * let go are put back in their layout positions too, unless one is or holds
   * an element attached now.
   */
  (): void;
  /**
   * Changes the options of every adopted child in place, keeping each
   * particle where it is, and adopts children added later with them.
   */
  update(options: AttachOptions): void;
  /** The particles of the children adopted now, in the order they were adopted. */
  readonly particles: readonly Particle[];
};

/**
 * Attaches each element child of `container` as a particle with `options`,
 * one level deep, and keeps doing so as children are added or removed. Each
 * adopted element is moved itself. A child that is, or contains, an element
 * already attached, or an Attractor, is skipped and keeps its own settings.
 * One that comes to hold either later is let go where it is, keeping its
 * `translate`. A child that no longer is or holds either, whenever that
 * happens, is adopted with the current options, starting where it is and not
 * moving.
 *
 * Call it from an effect, never during render. Returns a cleanup that
 * detaches every adopted child and stops watching, and that also carries
 * `update`, to change the options of every adopted child in place.
 */
export function adoptChildren(
  container: HTMLElement,
  options: AttachOptions = {},
): Adoption {
  const adopted = new Map<Element, Attachment>();
  // Children let go where they were, keeping the offset adoption gave them.
  const letGoChildren = new Set<HTMLElement>();

  function adopt(child: Element) {
    if (!(child instanceof HTMLElement) || adopted.has(child)) return;
    if (isOrHolds(child, PARTICLE_ATTRIBUTE)) return;
    // An Attractor pulls; it is never a particle itself, nor is a child
    // holding one, as Framer's container round a component instance is.
    if (isOrHolds(child, ATTRACTOR_ATTRIBUTE)) return;
    // A let-go child adopted again starts from the offset it kept.
    letGoChildren.delete(child);
    adopted.set(child, attachParticle(child, options));
  }

  // A child removed from the container goes back to its layout position.
  function remove(child: Node) {
    if (child instanceof HTMLElement && letGoChildren.delete(child)) {
      putBack(child);
    }
    const attachment = adopted.get(child as Element);
    if (!attachment) return;
    adopted.delete(child as Element);
    attachment.detach();
  }

  // A let-go child stays where it was, its offset kept.
  function letGo(child: HTMLElement) {
    const attachment = adopted.get(child);
    if (!attachment) return;
    adopted.delete(child);
    letGoChildren.add(child);
    attachment.detach({ keepPlace: true });
  }

  for (const child of container.children) adopt(child);

  // Someone else marked an element on or inside an adopted child, as a
  // Particle or Attractor added later does when its effect runs after this
  // observer has seen it: adoption lets the child go, and puts back the mark
  // that letting it go may have taken off.
  function letGoHolding(marked: Element, attribute: string) {
    for (const child of adopted.keys()) {
      if (!child.contains(marked)) continue;
      letGo(child as HTMLElement);
      if (child === marked) marked.setAttribute(attribute, "");
      return;
    }
  }

  // The direct child of the container that is or holds `node`, if any.
  function directChild(node: Node): Element | null {
    let current: Node | null = node;
    while (current && current.parentNode !== container) {
      current = current.parentNode;
    }
    return current as Element | null;
  }

  const observer = new MutationObserver((records) => {
    // Children that may have lost their last mark. The records only say
    // where to look; whether to adopt is read from the page as it is now.
    const affected = new Set<Element>();
    for (const record of records) {
      record.removedNodes.forEach(remove);
      record.addedNodes.forEach((node) => {
        if (node.parentNode === container) adopt(node as Element);
      });
      const target = record.target as Element;
      const attribute = record.attributeName;
      if (attribute && target.hasAttribute(attribute)) {
        letGoHolding(target, attribute);
      } else if (
        attribute ||
        (target !== container && record.removedNodes.length > 0)
      ) {
        // A mark taken off, or a node removed from inside a child.
        const child = directChild(target);
        if (child) affected.add(child);
      }
    }
    for (const child of affected) adopt(child);
    // Drops the marks adoption itself just wrote or removed.
    observer.takeRecords();
  });
  observer.observe(container, {
    childList: true,
    subtree: true,
    attributeFilter: [PARTICLE_ATTRIBUTE, ATTRACTOR_ATTRIBUTE],
  });

  function stop() {
    observer.disconnect();
    for (const attachment of adopted.values()) attachment.detach();
    adopted.clear();
    for (const child of letGoChildren) putBack(child);
    letGoChildren.clear();
  }

  const adoption = Object.assign(stop, {
    update(next: AttachOptions) {
      options = next;
      for (const attachment of adopted.values()) attachment.update(next);
    },
  });
  // A getter, which Object.assign would read once rather than copy.
  return Object.defineProperty(adoption, "particles", {
    get: () => [...adopted.values()].map(({ particle }) => particle),
  }) as Adoption;
}

// Clears the offset a let-go child kept, unless the child is or holds an
// element attached now: its `translate` then belongs to its own particle, or
// a particle inside it measured its Home with that offset on.
function putBack(child: HTMLElement) {
  if (!isOrHolds(child, PARTICLE_ATTRIBUTE)) child.style.translate = "";
}

function isOrHolds(element: Element, attribute: string): boolean {
  const selector = `[${attribute}]`;
  return element.matches(selector) || element.querySelector(selector) !== null;
}
