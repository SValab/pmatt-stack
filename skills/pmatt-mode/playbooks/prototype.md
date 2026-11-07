### Prototype

**You own the design decision, not the code. The prototype is a throwaway instrument. The real build follows Feature.**

1. Scope the decision the prototype exists to make. If there is no decision to make, skip the prototype and route to Feature.
2. Run **prototype**. It owns the build, the variants behind one switcher, and the verdict.
3. Verify each variant by observing it on the real surface. For a visual decision, drive each variant through the project's `verify-<app>` skill, or the built-in browser when none exists, and screenshot it. For a behavioral or timing decision, log the timing or print the output.
4. Hand the chosen direction to Feature, or to **architect** for the shape.

**Reply:** the variants explored, the evidence, tradeoffs, your recommendation, and the scratch path. Say plainly that the prototype is throwaway.
