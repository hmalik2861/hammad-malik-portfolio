it('changes order QA-104 from Pending to Shipped and disables shipping', () => {
  cy.visit('/');
  cy.contains('QA-104').should('be.visible');
  cy.get('[data-cy="order-status"]').should('have.text', 'Pending');
  cy.get('[data-cy="ship-order"]').click();
  cy.get('[data-cy="order-status"]').should('have.text', 'Shipped');
  cy.get('[data-cy="ship-order"]').should('be.disabled');
});
