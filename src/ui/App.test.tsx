// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { App } from './App.tsx';

afterEach(cleanup);

describe('App', () => {
  it('affiche le titre du jeu', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Midi pile' })).toBeDefined();
  });
});
