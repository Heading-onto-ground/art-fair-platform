import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const requireAdminSession = vi.fn();
const listEnrollments = vi.fn();
const createEnrollment = vi.fn();
const searchArtistProfiles = vi.fn();
const getEnrollment = vi.fn();
const updateEnrollment = vi.fn();
const listSelectableArtworks = vi.fn();
const selectArtwork = vi.fn();
const unselectArtwork = vi.fn();

vi.mock("@/lib/apiGuards", () => ({
  requireAdminSession: () => requireAdminSession(),
}));

vi.mock("@/lib/promotion/store", async () => {
  const actual = await vi.importActual<typeof import("@/lib/promotion/store")>("@/lib/promotion/store");
  return {
    ...actual,
    listEnrollments: (...args: unknown[]) => listEnrollments(...args),
    createEnrollment: (...args: unknown[]) => createEnrollment(...args),
    searchArtistProfiles: (...args: unknown[]) => searchArtistProfiles(...args),
    getEnrollment: (...args: unknown[]) => getEnrollment(...args),
    updateEnrollment: (...args: unknown[]) => updateEnrollment(...args),
    listSelectableArtworks: (...args: unknown[]) => listSelectableArtworks(...args),
    selectArtwork: (...args: unknown[]) => selectArtwork(...args),
    unselectArtwork: (...args: unknown[]) => unselectArtwork(...args),
  };
});

import { GET as listRoute, POST as createRoute } from "@/app/api/admin/promotion/enrollments/route";
import { GET as lookupRoute } from "@/app/api/admin/promotion/lookup/artists/route";
import { GET as detailRoute } from "@/app/api/admin/promotion/enrollments/[id]/route";
import { GET as worksRoute, POST as selectWorkRoute } from "@/app/api/admin/promotion/enrollments/[id]/works/route";
import { GET as contentsRoute } from "@/app/api/admin/promotion/enrollments/[id]/contents/route";
import { GET as galleriesRoute } from "@/app/api/admin/promotion/enrollments/[id]/galleries/route";
import { GET as summaryRoute } from "@/app/api/admin/promotion/enrollments/[id]/summary/route";
import { GET as galleryLookupRoute } from "@/app/api/admin/promotion/lookup/galleries/route";
import { GET as contactsRoute, POST as createContactRoute } from "@/app/api/admin/promotion/enrollments/[id]/contacts/route";
import { PATCH as patchContactRoute } from "@/app/api/admin/promotion/enrollments/[id]/contacts/[draftId]/route";
import { PromotionError } from "@/lib/promotion/store";

function unauthorized() {
  requireAdminSession.mockReturnValue({
    admin: null,
    error: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
  });
}

function authorized() {
  requireAdminSession.mockReturnValue({
    admin: { email: "admin@rob-roleofbridge.com", role: "admin", isAdmin: true },
    error: null,
  });
}

describe("artist promotion admin routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("keeps admin session checks in every promotion route", () => {
    const files = [
      "app/api/admin/promotion/enrollments/route.ts",
      "app/api/admin/promotion/enrollments/[id]/route.ts",
      "app/api/admin/promotion/enrollments/[id]/works/route.ts",
      "app/api/admin/promotion/lookup/artists/route.ts",
      "app/api/admin/promotion/lookup/galleries/route.ts",
      "app/api/admin/promotion/enrollments/[id]/contents/route.ts",
      "app/api/admin/promotion/enrollments/[id]/contents/[contentId]/route.ts",
      "app/api/admin/promotion/enrollments/[id]/galleries/route.ts",
      "app/api/admin/promotion/enrollments/[id]/galleries/[targetId]/route.ts",
      "app/api/admin/promotion/enrollments/[id]/summary/route.ts",
      "app/api/admin/promotion/enrollments/[id]/contacts/route.ts",
      "app/api/admin/promotion/enrollments/[id]/contacts/[draftId]/route.ts",
    ];
    for (const file of files) {
      const source = readFileSync(resolve(file), "utf8");
      expect(source).toContain("requireAdminSession");
    }
  });

  it("rejects unauthenticated enrollment access", async () => {
    unauthorized();
    const list = await listRoute();
    const create = await createRoute(new Request("http://localhost/api/admin/promotion/enrollments", { method: "POST", body: "{}" }));
    const lookup = await lookupRoute(new Request("http://localhost/api/admin/promotion/lookup/artists?q=1wh13"));
    const detail = await detailRoute(new Request("http://localhost/api/admin/promotion/enrollments/e1"), { params: { id: "e1" } });
    const works = await worksRoute(new Request("http://localhost/api/admin/promotion/enrollments/e1/works"), { params: { id: "e1" } });
    expect(list.status).toBe(401);
    expect(create.status).toBe(401);
    expect(lookup.status).toBe(401);
    expect(detail.status).toBe(401);
    expect(works.status).toBe(401);
    expect(listEnrollments).not.toHaveBeenCalled();
    expect(createEnrollment).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated phase 2 desk access", async () => {
    unauthorized();
    const contents = await contentsRoute(new Request("http://localhost/api/admin/promotion/enrollments/e1/contents"), { params: { id: "e1" } });
    const galleries = await galleriesRoute(new Request("http://localhost/api/admin/promotion/enrollments/e1/galleries"), { params: { id: "e1" } });
    const summary = await summaryRoute(new Request("http://localhost/api/admin/promotion/enrollments/e1/summary"), { params: { id: "e1" } });
    const lookup = await galleryLookupRoute(new Request("http://localhost/api/admin/promotion/lookup/galleries?q=paris"));
    expect(contents.status).toBe(401);
    expect(galleries.status).toBe(401);
    expect(summary.status).toBe(401);
    expect(lookup.status).toBe(401);
  });

  it("rejects unauthenticated phase 3 contact access", async () => {
    unauthorized();
    const list = await contactsRoute(new Request("http://localhost/api/admin/promotion/enrollments/e1/contacts"), { params: { id: "e1" } });
    const create = await createContactRoute(
      new Request("http://localhost/api/admin/promotion/enrollments/e1/contacts", { method: "POST", body: "{}" }),
      { params: { id: "e1" } },
    );
    const patch = await patchContactRoute(
      new Request("http://localhost/api/admin/promotion/enrollments/e1/contacts/d1", { method: "PATCH", body: "{}" }),
      { params: { id: "e1", draftId: "d1" } },
    );
    expect(list.status).toBe(401);
    expect(create.status).toBe(401);
    expect(patch.status).toBe(401);
  });

  it("creates an enrollment for an authenticated admin", async () => {
    authorized();
    createEnrollment.mockResolvedValue({
      id: "enroll-1",
      status: "draft",
      startsAt: null,
      endsAt: null,
      consentAt: null,
      notes: null,
      provenance: "OPERATOR_RECORDED",
      artistEntityId: null,
      artistProfile: { id: "profile-1", artistId: "1wh13", name: "1wh13" },
      _count: { selectedWorks: 0 },
      createdAt: new Date("2026-12-25T00:00:00.000Z"),
      updatedAt: new Date("2026-12-25T00:00:00.000Z"),
    });

    const res = await createRoute(
      new Request("http://localhost/api/admin/promotion/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artistId: "1wh13", status: "draft" }),
      }),
    );
    const data = await res.json();
    expect(res.status).toBe(201);
    expect(data.enrollment.id).toBe("enroll-1");
    expect(createEnrollment).toHaveBeenCalled();
  });

  it("returns 409 when the artist is already enrolled", async () => {
    authorized();
    createEnrollment.mockRejectedValue(new PromotionError("already_enrolled", 409));
    const res = await createRoute(
      new Request("http://localhost/api/admin/promotion/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artistId: "1wh13" }),
      }),
    );
    expect(res.status).toBe(409);
  });

  it("blocks selecting another artist's work", async () => {
    authorized();
    selectArtwork.mockRejectedValue(new PromotionError("artwork_not_owned", 403));
    const res = await selectWorkRoute(
      new Request("http://localhost/api/admin/promotion/enrollments/e1/works", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artworkId: "other-work" }),
      }),
      { params: { id: "e1" } },
    );
    expect(res.status).toBe(403);
    const data = await res.json();
    expect(data.error).toBe("artwork_not_owned");
  });

  it("selects a public work that belongs to the enrolled artist", async () => {
    authorized();
    selectArtwork.mockResolvedValue({
      id: "sel-1",
      artworkId: "work-1",
      sortOrder: 0,
      note: null,
      provenance: "OPERATOR_RECORDED",
    });
    const res = await selectWorkRoute(
      new Request("http://localhost/api/admin/promotion/enrollments/e1/works", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ artworkId: "work-1" }),
      }),
      { params: { id: "e1" } },
    );
    expect(res.status).toBe(200);
    expect(selectArtwork).toHaveBeenCalledWith("e1", "work-1", undefined);
  });

  it("does not restore direct artwork upload", () => {
    const source = readFileSync(resolve("app/api/artist/artworks/route.ts"), "utf8");
    expect(source).toContain("direct_upload_removed");
    expect(source).toContain("status: 410");
  });
});
