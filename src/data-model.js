(() => {
  const SCHEMA_VERSION = 3;
  const SOURCE = Object.freeze({ key: "official", label: "Meta 官方 ZIP" });

  function migrateProfiles(input) {
    const source = input && typeof input === "object" ? input : {};
    const profiles = {};
    let changed = false;
    for (const [rawProfile, rawData] of Object.entries(source)) {
      const profile = cleanProfile(rawProfile);
      if (!profile) {
        changed = true;
        continue;
      }
      const migrated = migrateProfileData(rawData);
      if (migrated.data.official) profiles[profile] = migrated.data;
      else changed = true;
      changed = changed || migrated.changed || profile !== rawProfile;
    }
    return { profiles, changed };
  }

  function migrateProfileData(input) {
    const raw = input && typeof input === "object" ? input : {};
    const candidate = raw.official || raw.datasets?.official || null;
    const official = candidate ? normalizeDataset(candidate) : null;
    const data = { schemaVersion: SCHEMA_VERSION, official };
    return {
      data,
      changed: raw.schemaVersion !== SCHEMA_VERSION || Boolean(raw.datasets) || Boolean(raw.live) || Boolean(raw.pendingLive)
    };
  }

  function getOfficialDataset(profileData) {
    return migrateProfileData(profileData).data.official;
  }

  function setOfficialDataset(profileData, payload) {
    const migrated = migrateProfileData(profileData).data;
    const importedAt = payload.importedAt || new Date().toISOString();
    migrated.official = normalizeDataset({
      ...payload,
      source: "official",
      importedAt,
      settledAt: payload.settledAt || importedAt,
      exportDate: payload.exportDate || importedAt
    });
    return migrated;
  }

  function normalizeDataset(input) {
    const raw = input && typeof input === "object" ? input : {};
    const importedAt = raw.importedAt || raw.updatedAt || new Date().toISOString();
    return {
      source: "official",
      importedAt,
      settledAt: raw.settledAt || importedAt,
      exportDate: raw.exportDate || importedAt,
      sourceFiles: Array.isArray(raw.sourceFiles) ? [...raw.sourceFiles] : [],
      following: normalizeSnapshot(raw.following),
      followers: normalizeSnapshot(raw.followers)
    };
  }

  function normalizeSnapshot(input) {
    const raw = input && typeof input === "object" ? input : {};
    const accounts = uniqueAccounts(raw.accounts);
    return {
      capturedAt: raw.capturedAt || new Date().toISOString(),
      complete: true,
      quality: "official",
      finishReason: "meta-export",
      total: accounts.length,
      accounts
    };
  }

  function uniqueAccounts(input) {
    const accounts = new Map();
    for (const account of Array.isArray(input) ? input : []) {
      const username = cleanProfile(account?.username);
      if (!username) continue;
      const previous = accounts.get(username);
      accounts.set(username, {
        username,
        displayName: String(account?.displayName || previous?.displayName || "").trim(),
        url: `https://www.threads.com/@${encodeURIComponent(username)}`
      });
    }
    return [...accounts.values()];
  }

  function cleanProfile(value) {
    const profile = String(value || "").trim().replace(/^@+/, "").toLocaleLowerCase("en-US");
    return /^[a-z0-9._]{1,64}$/i.test(profile) ? profile : "";
  }

  globalThis.TFKDataModel = Object.freeze({
    SCHEMA_VERSION,
    SOURCE,
    migrateProfiles,
    migrateProfileData,
    getOfficialDataset,
    setOfficialDataset,
    sourceLabel: () => SOURCE.label
  });
})();
