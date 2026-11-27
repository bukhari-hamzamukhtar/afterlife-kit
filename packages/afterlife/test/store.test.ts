import { describe, it, expect, beforeEach, vi } from "vitest";
import { createStore, type Store } from "../src/store/store";
import type { Op } from "../src/core/types";

describe("Store", () => {
  describe("persistence", () => {
    it("persists then reopens restores state", async () => {
      const dbName = "persist-test-" + Math.random();
      
      // Create first store and write data
      const store1 = createStore({
        name: dbName,
        now: () => Date.now(),
      });
      await store1.ready;
      await store1.put("customers", "c1", { name: "John", balance: 100 });
      await store1.put("customers", "c2", { name: "Jane", balance: 200 });
      store1.close();

      // Reopen and verify data (same db name)
      const store2 = createStore({
        name: dbName,
        now: () => Date.now(),
      });
      await store2.ready;
      const customers = store2.query("customers");
      expect(customers).toHaveLength(2);
      expect(customers.find((c) => c.id === "c1")?.name).toBe("John");
      expect(customers.find((c) => c.id === "c2")?.balance).toBe(200);
      store2.close();
    });
  });

  describe("outbox and ack", () => {
    it("puts ops in outbox and acks remove them", async () => {
      const store = createStore({
        name: "outbox-test-" + Math.random(),
        now: () => Date.now(),
      });
      await store.ready;

      // Write some data
      await store.put("customers", "c1", { name: "John" });
      await store.put("customers", "c2", { name: "Jane" });

      // Check outbox has 2 ops
      const outboxOps = await store.outbox();
      expect(outboxOps).toHaveLength(2);

      // Ack the first op
      await store.ack([outboxOps[0]!.id]);

      // Check outbox now has 1 op
      const remainingOps = await store.outbox();
      expect(remainingOps).toHaveLength(1);
      expect(remainingOps[0]?.id).toBe(outboxOps[1]!.id);

      store.close();
    });
  });

  describe("query and get", () => {
    it("returns docs excluding deleted", async () => {
      const store = createStore({
        name: "query-test-" + Math.random(),
        now: () => Date.now(),
      });
      await store.ready;

      // Create a doc
      await store.put("customers", "c1", { name: "John" });

      // Query returns it
      expect(store.query("customers")).toHaveLength(1);
      expect(store.get("customers", "c1")?.name).toBe("John");

      // Delete the doc
      await store.remove("customers", "c1");

      // Query excludes deleted
      expect(store.query("customers")).toHaveLength(0);
      expect(store.get("customers", "c1")).toBeUndefined();

      store.close();
    });
  });

  describe("subscribe", () => {
    it("notifies subscribers on changes", async () => {
      const store = createStore({
        name: "subscribe-test-" + Math.random(),
        now: () => Date.now(),
      });
      await store.ready;

      const fn = vi.fn();
      const unsub = store.subscribe(fn);

      await store.put("test", "d1", { value: 1 });
      expect(fn).toHaveBeenCalledTimes(1);

      unsub();
      await store.put("test", "d2", { value: 2 });
      expect(fn).toHaveBeenCalledTimes(1);

      store.close();
    });
  });

  describe("ingest", () => {
    it("merges remote ops into local state", async () => {
      const store = createStore({
        name: "ingest-test-" + Math.random(),
        now: () => Date.now(),
      });
      await store.ready;

      // Write local op
      await store.put("customers", "c1", { name: "Local John" });

      // Ingest remote op for same doc (different field)
      const remoteOp: Op = {
        id: "remote-1",
        hlc: "000000000000001-00001-remote",
        device: "remote",
        collection: "customers",
        doc: "c1",
        field: "balance",
        value: 100,
      };
      await store.ingest([remoteOp]);

      // Both fields present
      const doc = store.get("customers", "c1");
      expect(doc?.name).toBe("Local John");
      expect(doc?.balance).toBe(100);

      store.close();
    });
  });

  describe("meta", () => {
    it("stores and retrieves metadata", async () => {
      const store = createStore({
        name: "meta-test-" + Math.random(),
        now: () => Date.now(),
      });
      await store.ready;

      await store.setMeta("lastSync", "12345");
      expect(await store.getMeta("lastSync")).toBe("12345");

      store.close();
    });
  });
});