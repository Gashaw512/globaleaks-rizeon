describe("RizeON reporting assistant", () => {
  beforeEach(() => {
    cy.visit("/#/");
    cy.get(".rizeon-chat-launcher").should("be.visible").click();
    cy.get("#rizeon-chat-window").should("be.visible");
    cy.get(".rizeon-chat-welcome-prompts").should("be.visible");
  });

  it("shows the visitor question and assistant answer as separate messages", () => {
    const question = "Can I report anonymously?";
    cy.get("#rizeon-chat-input").type(question);
    cy.get(".rizeon-chat-compose button[type='submit']").click();
    cy.get(".rizeon-chat-row.from-visitor .rizeon-chat-bubble").last().should("contain.text", question);
    cy.get(".rizeon-chat-row:not(.from-visitor) .rizeon-chat-bubble").last().should("contain.text", "identity");
  });

  it("turns a welcome suggestion into a visible visitor message", () => {
    const starter = "Can I report anonymously?";
    cy.get(".rizeon-chat-welcome-prompts button").contains(starter).click();
    cy.get(".rizeon-chat-row.from-visitor .rizeon-chat-bubble").should("contain.text", starter);
    cy.get(".rizeon-chat-row:not(.from-visitor) .rizeon-chat-bubble").should("have.length.at.least", 2);
    cy.get(".rizeon-chat-welcome-prompts").should("not.exist");
  });

  it("preserves consecutive exchanges in the chat history", () => {
    cy.get("#rizeon-chat-input").type("How do I submit a concern?{enter}");
    cy.get(".rizeon-chat-row:not(.from-visitor) .rizeon-chat-bubble").last().should("contain.text", "reporting button");
    cy.get("#rizeon-chat-input").type("How can I follow up?{enter}");
    cy.get(".rizeon-chat-row.from-visitor .rizeon-chat-bubble").last().should("contain.text", "How can I follow up?");
    cy.get(".rizeon-chat-row.from-visitor .rizeon-chat-bubble").should("have.length", 2);
  });

  it("requires confirmation before clearing the conversation", () => {
    cy.get("#rizeon-chat-input").type("Hello{enter}");
    cy.get(".rizeon-chat-new").click();
    cy.get(".rizeon-chat-confirm").should("be.visible").contains("Start a new conversation?");
    cy.get(".rizeon-chat-confirm-cancel").click();
    cy.get(".rizeon-chat-confirm").should("not.exist");
    cy.get(".rizeon-chat-new").click();
    cy.get(".rizeon-chat-confirm-clear").click();
    cy.get(".rizeon-chat-row.from-visitor").should("not.exist");
    cy.get(".rizeon-chat-thread").should("contain.text", "Let's start fresh");
  });

  it("keeps the composer visible on a mobile viewport", () => {
    cy.viewport(390, 844);
    cy.get(".rizeon-chat-window").should("be.visible");
    cy.get("#rizeon-chat-input").should("be.visible");
    cy.get(".rizeon-chat-compose button[type='submit']").should("be.visible");
  });
});
