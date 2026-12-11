import { execSync } from 'node:child_process';

function readRev() {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'v2.9';
  }
}

export const buildInfo = {
  rev: readRev(),
  date: new Date().toISOString().split('T')[0],
};

export const sitePages = {
  portfolio: {
    path: '/',
    title: 'Pranav Praveen (TwistedVis) | Android & Linux Systems',
    description: 'Explore Pranav Praveen’s work on custom Android ROMs for Nothing Phone (2a) and 2a Plus, AOSP device bring-up, Linux automation, and defensive security tools.',
  },
  resume: {
    path: '/resume/',
    title: 'Résumé | Pranav Praveen (TwistedVis)',
    description: 'View Pranav Praveen’s education, technical skills, and open-source projects across Android platform development, Linux systems, and cybersecurity.',
  },
} as const;
