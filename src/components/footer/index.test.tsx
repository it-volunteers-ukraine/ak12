import { render, screen } from "@testing-library/react";
import { Footer } from "./index";

jest.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: () => null,
}));

describe("Footer", () => {
  it("renders a single current-year copyright symbol when content includes an older one", () => {
    const year = new Date().getFullYear();

    render(
      <Footer
        contacts={null}
        menu={null}
        content={{
          title: "Unit",
          description: "Description",
          copyright: "© 2026. All rights reserved.",
          copyrightOwner: "Unit",
        }}
      />,
    );

    expect(screen.getByText(`© ${year}. All rights reserved.`)).toBeInTheDocument();
  });
});
