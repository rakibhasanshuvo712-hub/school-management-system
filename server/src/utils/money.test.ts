import { describe, expect, it } from 'vitest';
import { calculateDue, calculateGrade, toPaisa, toNumber } from './money';

describe('money and grading utilities', () => {
  it('converts decimal values accurately to paisa without float drift', () => {
    expect(toPaisa(1650.5)).toBe(165050);
    expect(toPaisa('100.10')).toBe(10010);
    expect(toNumber(1650.556)).toBe(1650.56);
  });

  it('calculates remaining due safely and never goes negative', () => {
    expect(calculateDue(1650, 1000)).toBe(650);
    expect(calculateDue(1650, 1650)).toBe(0);
    expect(calculateDue(1000, 1200)).toBe(0);
    expect(calculateDue(100.3, 100.1)).toBe(0.2);
  });

  it('computes Bangladesh GPA and letter grades accurately', () => {
    expect(calculateGrade(85, 100, 33)).toEqual({ grade: 'A+', gpa: 5.0, isPassed: true });
    expect(calculateGrade(72, 100, 33)).toEqual({ grade: 'A', gpa: 4.0, isPassed: true });
    expect(calculateGrade(65, 100, 33)).toEqual({ grade: 'A-', gpa: 3.5, isPassed: true });
    expect(calculateGrade(55, 100, 33)).toEqual({ grade: 'B', gpa: 3.0, isPassed: true });
    expect(calculateGrade(32, 100, 33)).toEqual({ grade: 'F', gpa: 0.0, isPassed: false });
  });
});
