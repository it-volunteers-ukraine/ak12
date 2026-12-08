"use client";

import { getStyles } from "./styles";
import { ContactsSchema, FooterContent, HeaderLink } from "@/schemas";
import Image from "next/image";
import { Logo } from "../../../public/images";
import { SocialLinkList } from "../socialLinkList";
import { ContactsType } from "@/constants";
import { useTranslations } from "next-intl";
import { scrollToSection } from "@/utils/scrollToSection";

type FooterProps = {
  menu: HeaderLink[] | null;

  content: FooterContent | null;
  contacts: ContactsSchema | null;
};

export const Footer = ({ contacts, content, menu }: FooterProps) => {
  const translations = useTranslations("footer");

  const styles = getStyles();
  // Strips a leading "© <year>." (optionally prefixed with "Copyright") from the stored text,
  // because the current year and the symbol are rendered separately below.
  const copyright = content?.copyright?.replace(/^(?:copyright\s*)?©\s*(?:\d{4}\b\.?\s*)?/i, "");

  const handleClickMenu = (idSection: string | undefined) => {
    if (idSection) {
      scrollToSection(idSection);
    }
  };

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>
        <div className={styles.containerTitle}>
          <div className="mb-4 flex items-center gap-2">
            <Image
              width={35}
              height={40}
              alt="Company logo"
              src={content?.logoImg?.secureUrl || Logo}
              className="h-7 w-6"
            />
            <p className={"text-soft-blush font-ermilov text-[20px]"}>{content?.title}</p>
          </div>
          <p className={styles.text}>{content?.description}</p>
        </div>

        <div className={styles.containerNavAndContact}>
          {menu && menu.length > 0 && (
            <nav>
              <p className={styles.subTitle}>{translations("navigation")}</p>

              <ul className={styles.menuList}>
                {menu.map((item, index) => {
                  return (
                    <li key={item.idSection || index} className="flex h-5 items-center">
                      <button onClick={() => handleClickMenu(item.idSection)} className={styles.link}>
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          )}

          {contacts?.info && contacts.info.length > 0 && (
            <div className="justify-self-end">
              <p className={styles.subTitle}>{translations("contact")}</p>
              <ul className="tablet:gap-4 flex flex-col gap-2">
                {contacts.info.map((item, index) => {
                  let href = item.href;
                  let textLink = item.textHref;

                  if (item.type === ContactsType.PHONE) {
                    href = `tel:${href}`;
                    textLink = item.href;
                  } else if (item.type === ContactsType.EMAIL) {
                    href = `mailto:${href}`;
                    textLink = item.href;
                  }

                  return (
                    <li key={item.href + index} className="flex flex-col gap-1">
                      <p className={styles.labelContacts}>{item.label}</p>
                      <a href={href} className={styles.textContacts} target="_blank" rel="noopener noreferrer">
                        {textLink}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {contacts?.socialLinks && contacts.socialLinks.length > 0 && (
            <div>
              <p className={styles.socialTitle}>{translations("social")}</p>
              <SocialLinkList isFooter socialLinks={contacts.socialLinks} />
            </div>
          )}
        </div>
      </div>
      <div className={styles.containerCopyright}>
        <p className={styles.copyrightText}>
          © {new Date().getFullYear()}. {copyright}
        </p>
        <p className={styles.copyrightText}>{content?.copyrightOwner}</p>
      </div>
    </footer>
  );
};
