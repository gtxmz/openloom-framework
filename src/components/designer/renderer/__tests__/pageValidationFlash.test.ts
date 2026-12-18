// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIELD_ERROR_FLASH_CLASS, flashFieldError, revealFieldError } from "../pageValidation";

describe("校验失败高亮", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("添加高亮类并在超时后移除", () => {
    vi.useFakeTimers();
    const el = document.createElement("div");
    document.body.appendChild(el);
    expect(flashFieldError(el)).toBe(true);
    expect(el.classList.contains(FIELD_ERROR_FLASH_CLASS)).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(el.classList.contains(FIELD_ERROR_FLASH_CLASS)).toBe(true);
    vi.advanceTimersByTime(600);
    expect(el.classList.contains(FIELD_ERROR_FLASH_CLASS)).toBe(false);
  });

  it("连续触发会延长高亮而不是提前消失", () => {
    vi.useFakeTimers();
    const el = document.createElement("div");
    document.body.appendChild(el);
    flashFieldError(el);
    vi.advanceTimersByTime(1000);
    flashFieldError(el);
    vi.advanceTimersByTime(1000);
    expect(el.classList.contains(FIELD_ERROR_FLASH_CLASS)).toBe(true);
    vi.advanceTimersByTime(600);
    expect(el.classList.contains(FIELD_ERROR_FLASH_CLASS)).toBe(false);
  });

  it("空元素不抛错", () => {
    expect(flashFieldError(null)).toBe(false);
    expect(revealFieldError(undefined)).toBe(false);
  });
});
