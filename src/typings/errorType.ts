export class JSError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "JSError"; // 子类实例自身name会覆盖原型getter
  }
}
