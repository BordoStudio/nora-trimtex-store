import assert from "node:assert/strict";
import test from "node:test";
import { config } from "./config.js";
import { sendEmail, sendOwnerNotification, type Mailer } from "./email.js";

test("owner notifications reach both recipients; verification goes only to the customer", async () => {
  const original = { ...config };
  const sent: Array<Parameters<Mailer["send"]>[0]> = [];
  Object.assign(config, { EMAIL: { send: async (message: typeof sent[number]) => { sent.push(message); } }, NOTIFICATION_TO_EMAIL: "owner@example.com", NOTIFICATION_COPY_TO_EMAIL: "copy@example.com" });
  try {
    await sendOwnerNotification({ subject: "Order", text: "New order", replyTo: "customer@example.com" });
    assert.deepEqual(sent.map((message) => message.to), ["owner@example.com", "copy@example.com"]);
    assert.deepEqual(sent[0]!.from, { email: "info@noratrim.com", name: "Nora TrimTex" });
    assert.equal(sent[0]!.replyTo, "customer@example.com");
    sent.length = 0;
    await sendEmail({ to: "customer@example.com", subject: "Code", text: "123456" });
    assert.deepEqual(sent.map((message) => message.to), ["customer@example.com"]);
    config.NOTIFICATION_COPY_TO_EMAIL = config.NOTIFICATION_TO_EMAIL;
    sent.length = 0;
    await sendOwnerNotification({ subject: "Order", text: "New order" });
    assert.equal(sent.length, 1);
    config.EMAIL = undefined;
    await assert.rejects(sendEmail({ to: "customer@example.com", subject: "Code", text: "123456" }), "a missing connection is an error, not a silent loss");
  } finally {
    Object.assign(config, original);
  }
});
