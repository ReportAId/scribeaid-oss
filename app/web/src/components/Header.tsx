import { Link, NavLink } from "react-router";
import logo from "../assets/logo-full.png";
import { cn } from "@/lib/utils";
import { useCurrentDoctor } from "@/lib/queries/current-doctor";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { ChevronDown, LogOut, Settings } from "lucide-react";

const NAV_LINKS: {
  to: string;
  label: string;
}[] = [];

export function Header() {
  return (
    <header className="border-b print:hidden">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-4 sm:gap-8">
          <HomeLink />
          <NavMenu />
        </div>
        <div className="flex items-center gap-2">
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

function HomeLink() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <img src={logo} alt="ScribeAid Logo" className="h-8" />
    </Link>
  );
}

function NavMenu() {
  return (
    <nav className="flex gap-4">
      {NAV_LINKS.map((route) => {
        return (
          <NavLink
            key={route.to}
            to={route.to}
            className={({ isActive }) =>
              cn(
                "text-sm font-medium transition-colors hover:text-primary border-b-2 border-transparent pb-1",
                isActive && "text-foreground border-b-2 border-primary",
              )
            }
          >
            {route.label}
          </NavLink>
        );
      })}
    </nav>
  );
}

function UserMenu() {
  const { data: doctor } = useCurrentDoctor();
  if (!doctor) return null;

  const docLName = doctor.surname;
  const docFName = doctor.name;
  // Only a real address: a login proxy may pass an opaque user id instead.
  const docEmail = doctor.email?.includes("@") ? doctor.email : "";

  // A doctor who has not filled in their profile yet (first sign-in) has no
  // name: show their email until the setup dialog is completed.
  const hasName = Boolean(docFName && docLName);
  const docInitials =
    doctor.initials ||
    (hasName
      ? `${docFName[0]}${docLName[0]}`
      : (docEmail || "?")[0].toUpperCase());
  const docTitle = hasName ? `Dott. ${docLName}` : docEmail || "Profilo";
  const docTitleFull = hasName ? `Dott. ${docFName} ${docLName}` : docTitle;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center space-x-2 sm:space-x-4 hover:bg-primary/5 rounded-lg p-2 transition-colors duration-200">
          <div className="text-right hidden sm:block">
            <span className="text-sm font-medium text-foreground block">
              {docTitle}
            </span>
            <span className="text-xs text-muted-foreground block">
              {docFName}
            </span>
          </div>
          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center border border-primary/20 transition-colors duration-200 hover:bg-primary/20">
            <span className="text-sm font-semibold text-primary">
              {docInitials}
            </span>
          </div>
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56" align="end" forceMount>
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none">{docTitleFull}</p>
            <p className="text-xs leading-none text-muted-foreground">
              {docEmail}
            </p>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link to="/settings">
              <Settings className="mr-2 h-4 w-4" />
              <span>Impostazioni</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to="/logout">
              <LogOut className="mr-2 h-4 w-4" />
              <span>Logout</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
