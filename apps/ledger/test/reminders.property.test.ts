// Fast-check counterexamples will be recorded here if properties fail.

import { describe, it, expect } from "vitest"
import * as fc from "fast-check"
import { reminderIn } from "../src/strings"

describe("L1: Message placeholders resolved", () => {
  const languages = fc.constantFrom("en", "es", "pt", "fr", "ar", "hi", "ur", "id", "sw", "zh")
  const names = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes("{") && !s.includes("}"))
  const shops = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes("{") && !s.includes("}"))
  const amounts = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !s.includes("{") && !s.includes("}"))

  it("7, 8.1: reminderIn replaces all placeholders for any language", () => {
    fc.assert(
      fc.property(languages, names, shops, amounts, (lang, name, shop, amount) => {
        const text = reminderIn(lang, { name, shop, amount })
        // The text must contain the actual values
        expect(text).includes(name, `Text should contain name: "${name}"`)
        expect(text).includes(shop, `Text should contain shop: "${shop}"`)
        expect(text).includes(amount, `Text should contain amount: "${amount}"`)
        // No placeholders should remain
        expect(text).not.includes("{name}", "Text should not contain {name} placeholder")
        expect(text).not.includes("{shop}", "Text should not contain {shop} placeholder")
        expect(text).not.includes("{amount}", "Text should not contain {amount} placeholder")
      }),
      { numRuns: 200 }
    )
  })
})
