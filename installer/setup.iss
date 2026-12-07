; Inno Setup script: turns build\NovariaInsight into one Windows installer.
; Build (from the repository root):  powershell -ExecutionPolicy Bypass -File installer\build.ps1
;   or, after build.ps1 has filled build\NovariaInsight:  iscc /DAppVersion=1.0.0 installer\setup.iss
; Output: dist\NovariaInsight-Setup-<version>.exe
;
; Inside: node.exe (so the user installs nothing else), the production build (app\), the launcher with the
; first-run pop-up (launcher\), the small sample (sample_data\), the icon and the licence.
; NOT inside: any key, .env, database, test account, tests or the full legacy data.

#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

[Setup]
AppId={{9A4C2E71-3B5D-4F8A-B6C2-7D1E0F4A5B93}
AppName=Novaria Insight
AppVersion={#AppVersion}
AppPublisher=Capstone 1 student project
DefaultDirName={autopf}\NovariaInsight
DefaultGroupName=Novaria Insight
OutputDir=..\dist
OutputBaseFilename=NovariaInsight-Setup-{#AppVersion}
SetupIconFile=app.ico
UninstallDisplayIcon={app}\app.ico
Compression=lzma2/max
SolidCompression=yes
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
WizardStyle=modern
LicenseFile=..\LICENSE
CloseApplications=yes

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "..\build\NovariaInsight\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Novaria Insight"; Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher\launcher.mjs"""; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"; Comment: "Start Novaria Insight"
Name: "{group}\Novaria Insight settings"; Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher\launcher.mjs"" --settings"; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"; Comment: "Change the AI key or the data folders"
Name: "{group}\Uninstall Novaria Insight"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Novaria Insight"; Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher\launcher.mjs"""; WorkingDir: "{app}"; IconFilename: "{app}\app.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\node\node.exe"; Parameters: """{app}\launcher\launcher.mjs"""; WorkingDir: "{app}"; Description: "Start Novaria Insight now"; Flags: nowait postinstall skipifsilent

[Code]
// Settings (with the AI key), the database and the logs live in %APPDATA%\NovariaInsight, outside the
// install folder, so an update keeps them. On uninstall, ask before removing them (default: No).
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    DataDir := ExpandConstant('{userappdata}\NovariaInsight');
    if DirExists(DataDir) then
      if MsgBox('Also remove my data (settings with the AI key, the database with all submissions, and the logs)?',
                mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
        DelTree(DataDir, True, True, True);
  end;
end;
