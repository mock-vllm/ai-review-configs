#!/usr/bin/env node
/**
 * Zero-dependency validator for `ai-review-configs`.
 * Checks all profiles, referenced `labels.json`, `prechecks.json` (including
 * regex ReDoS guards), and `context/` directories.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const HEX_RE = /^[0-9a-fA-F]{6}$/;
const VALID_SEVERITIES = new Set(["MUST-FIX", "SHOULD-FIX", "NIT"]);
const VALID_PRECHECK_KINDS = new Set(["diff_added_regex", "file_touched", "companion_path_missing"]);

let errors = 0;

function fail(file, msg) {
  console.error(`ERROR [${file}]: ${msg}`);
  errors += 1;
}

function readJson(absPath, relPath) {
  try {
    return JSON.parse(readFileSync(absPath, "utf8"));
  } catch (err) {
    fail(relPath, `Invalid JSON: ${err.message}`);
    return null;
  }
}

function validateLabelsFile(relPath) {
  const abs = resolve(ROOT, relPath);
  if (!existsSync(abs)) {
    fail(relPath, "Referenced labels_config file does not exist");
    return;
  }
  const data = readJson(abs, relPath);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    fail(relPath, "labels.json must be a JSON object");
    return;
  }
  const seenNames = new Set();
  for (const field of ["priority_labels", "impact_labels", "merge_risk_labels"]) {
    if (!Array.isArray(data[field])) {
      fail(relPath, `${field} must be an array`);
      continue;
    }
    data[field].forEach((spec, idx) => {
      if (!spec || typeof spec.name !== "string" || !spec.name.trim()) {
        fail(relPath, `${field}[${idx}].name must be a non-empty string`);
        return;
      }
      const name = spec.name.trim();
      if (seenNames.has(name)) {
        fail(relPath, `Duplicate label name: ${name}`);
      }
      seenNames.add(name);
      if (typeof spec.color === "string" && !HEX_RE.test(spec.color.replace(/^#/, ""))) {
        fail(relPath, `${field}[${idx}].color (${spec.color}) must be a 6-digit hex color`);
      }
    });
  }
  if (data.area_labels !== undefined) {
    if (!Array.isArray(data.area_labels)) {
      fail(relPath, "area_labels must be an array when provided");
    } else {
      data.area_labels.forEach((spec, idx) => {
        if (!spec || typeof spec.name !== "string" || !spec.name.trim()) {
          fail(relPath, `area_labels[${idx}].name must be a non-empty string`);
          return;
        }
        const name = spec.name.trim();
        if (seenNames.has(name)) {
          fail(relPath, `Duplicate label name: ${name}`);
        }
        seenNames.add(name);
        if (typeof spec.color === "string" && !HEX_RE.test(spec.color.replace(/^#/, ""))) {
          fail(relPath, `area_labels[${idx}].color (${spec.color}) must be a 6-digit hex color`);
        }
      });
    }
  }
  if (data.deterministic_components !== undefined) {
    if (!Array.isArray(data.deterministic_components)) {
      fail(relPath, "deterministic_components must be an array when provided");
    } else {
      data.deterministic_components.forEach((rule, idx) => {
        if (!rule || typeof rule.label !== "string" || !rule.label.trim()) {
          fail(relPath, `deterministic_components[${idx}].label must be a non-empty string`);
        }
        if (typeof rule?.color === "string" && !HEX_RE.test(rule.color.replace(/^#/, ""))) {
          fail(relPath, `deterministic_components[${idx}].color (${rule.color}) must be a 6-digit hex color`);
        }
      });
    }
  }
}

function validatePrechecksFile(relPath) {
  const abs = resolve(ROOT, relPath);
  if (!existsSync(abs)) {
    fail(relPath, "Referenced prechecks_config file does not exist");
    return;
  }
  const data = readJson(abs, relPath);
  if (!data || !Array.isArray(data.prechecks)) {
    fail(relPath, "prechecks.json must have a `prechecks` array");
    return;
  }
  data.prechecks.forEach((rule, idx) => {
    if (!rule || typeof rule.rule_id !== "string" || !rule.rule_id.trim()) {
      fail(relPath, `prechecks[${idx}].rule_id is required`);
    }
    if (!VALID_SEVERITIES.has(rule?.severity)) {
      fail(relPath, `prechecks[${idx}].severity must be MUST-FIX, SHOULD-FIX, or NIT`);
    }
    if (!VALID_PRECHECK_KINDS.has(rule?.kind)) {
      fail(relPath, `prechecks[${idx}].kind is invalid: ${rule?.kind}`);
    }
    if (rule?.kind === "diff_added_regex") {
      const pattern = rule.pattern;
      if (typeof pattern !== "string" || pattern.length === 0 || pattern.length > 256) {
        fail(relPath, `prechecks[${idx}].pattern length must be 1..256`);
      } else if (/\([^)]*[+*][^)]*\)[+*{]/.test(pattern)) {
        fail(relPath, `prechecks[${idx}].pattern contains unsafe nested quantifier: ${pattern}`);
      } else {
        try {
          new RegExp(pattern);
        } catch (err) {
          fail(relPath, `prechecks[${idx}].pattern invalid RegExp: ${err.message}`);
        }
      }
    }
  });
}

const profilesDir = join(ROOT, "profiles");
if (!existsSync(profilesDir)) {
  fail("profiles", "Missing profiles/ directory");
} else {
  const files = readdirSync(profilesDir).filter((f) => f.endsWith(".json")).sort();
  if (files.length === 0) fail("profiles", "No profile JSON files found");
  for (const file of files) {
    const rel = `profiles/${file}`;
    const profile = readJson(join(profilesDir, file), rel);
    if (!profile) continue;
    if (typeof profile.repo !== "string" || !REPO_RE.test(profile.repo)) {
      fail(rel, `repo must be owner/name, got ${JSON.stringify(profile.repo)}`);
    } else {
      const expectedSlug = `${profile.repo.split("/")[1]}.json`;
      if (file !== expectedSlug) {
        fail(rel, `filename ${file} does not match repo slug ${expectedSlug}`);
      }
    }
    if (profile.pr_size_policy !== undefined) {
      const p = profile.pr_size_policy;
      if (!p || typeof p !== "object" || Array.isArray(p)) {
        fail(rel, "pr_size_policy must be an object");
      } else {
        for (const numField of [
          "hard_max_changed_lines",
          "focused_max_changed_lines",
          "focused_max_changed_files",
          "inline_diff_max_bytes",
        ]) {
          if (
            p[numField] !== undefined &&
            (!Number.isInteger(p[numField]) || p[numField] <= 0)
          ) {
            fail(rel, `pr_size_policy.${numField} must be a positive integer`);
          }
        }
        if (
          p.exempt_labels !== undefined &&
          (!Array.isArray(p.exempt_labels) ||
            p.exempt_labels.some((s) => typeof s !== "string" || !s.trim()))
        ) {
          fail(rel, "pr_size_policy.exempt_labels must be an array of non-empty strings");
        }
      }
    }
    if (profile.labels_config) validateLabelsFile(profile.labels_config);
    if (profile.prechecks_config) validatePrechecksFile(profile.prechecks_config);
    if (profile.knowledge_dir) {
      const absKnowledge = resolve(ROOT, profile.knowledge_dir);
      if (!existsSync(absKnowledge) || !statSync(absKnowledge).isDirectory()) {
        fail(rel, `knowledge_dir does not exist or is not a directory: ${profile.knowledge_dir}`);
      }
    }
  }
}

if (errors > 0) {
  console.error(`\nValidation failed with ${errors} error(s).`);
  process.exit(1);
}
console.log("All ai-review-configs validated successfully.");
