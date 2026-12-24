/** How much longer work takes on a component that is busy. A load of 1 means that it is full. */
export const slowdown = (load: number) => (load >= 1 ? Infinity : 1 / (1 - load));

/** The share of the work that a component can still do. */
export const served = (load: number) => (load > 1 ? 1 / load : 1);

/** The average of the last few values, so one bad moment does not count as a failure. */
export class Recent {
  private values: number[] = [];
  constructor(private readonly size: number) {}

  add(value: number): number {
    this.values.push(value);
    if (this.values.length > this.size) this.values.shift();
    return this.values.reduce((sum, item) => sum + item, 0) / this.values.length;
  }
}
