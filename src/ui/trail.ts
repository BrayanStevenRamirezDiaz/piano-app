/** El camino de pantallas recorrido, para que volver dentro de la app sea igual que el botón "atrás". */
export class Trail {
  private routes: string[] = [];
  private replacing = false;

  /** Se llama cada vez que cambia la dirección. */
  visit(route: string): void {
    if (this.replacing) {
      this.routes[this.routes.length - 1] = route;
      this.replacing = false;
      return;
    }
    const index = this.routes.lastIndexOf(route);
    if (index >= 0) this.routes.length = index + 1;
    else this.routes.push(route);
  }

  get previous(): string | undefined {
    return this.routes.at(-2);
  }

  /**
   * Cómo llegar a una pantalla: un número negativo son pasos atrás en el historial,
   * 0 es reemplazar la actual y null es que ya se está en ella.
   */
  stepsTo(route: string): number | null {
    const index = this.routes.lastIndexOf(route);
    if (index >= 0) return index === this.routes.length - 1 ? null : index - (this.routes.length - 1);
    this.replacing = true;
    return 0;
  }
}
