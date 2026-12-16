// Cocoa owns the menu bar and Settings window. File selection stays in Workspace.
#import <AppKit/AppKit.h>

typedef void (*OXCommand)(unsigned char);
@interface OXCommands : NSObject
@property(nonatomic) OXCommand send;
@property(nonatomic, strong) NSWindow *settings;
@property(nonatomic, strong) NSSegmentedControl *appearance;
@end

static OXCommands *commands;
static NSInteger currentMode;

void ox_set_appearance(unsigned char mode) {
    currentMode = mode;
    NSApp.appearance = mode == 1 ? [NSAppearance appearanceNamed:NSAppearanceNameAqua]
                     : mode == 2 ? [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua] : nil;
    commands.appearance.selectedSegment = mode;
}

@implementation OXCommands
- (void)openDocument:(id)sender { self.send(3); }
- (void)openLibrary:(id)sender { self.send(4); }
- (void)showGuide:(id)sender { self.send(5); }
- (void)changeMode:(NSSegmentedControl *)sender {
    ox_set_appearance((unsigned char)sender.selectedSegment);
    self.send((unsigned char)currentMode);
}
- (void)showSettings:(id)sender {
    if (!self.settings) {
        self.settings = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, 414, 126)
            styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable
            backing:NSBackingStoreBuffered defer:NO];
        self.settings.title = @"Oxiranyl Settings";
        self.settings.releasedWhenClosed = NO;
        [self.settings center];
        NSTextField *label = [NSTextField labelWithString:@"Appearance"];
        self.appearance = [NSSegmentedControl segmentedControlWithLabels:@[@"System", @"Light", @"Dark"]
            trackingMode:NSSegmentSwitchTrackingSelectOne target:self action:@selector(changeMode:)];
        self.appearance.selectedSegment = currentMode;
        self.appearance.accessibilityLabel = @"Appearance";
        self.appearance.selectedSegmentBezelColor = NSColor.darkGrayColor;
        NSTextField *detail = [NSTextField wrappingLabelWithString:@"System follows your Mac’s appearance. Changes also apply to Structure Library."];
        detail.textColor = NSColor.secondaryLabelColor;
        detail.font = [NSFont systemFontOfSize:NSFont.smallSystemFontSize];
        NSStackView *row = [NSStackView stackViewWithViews:@[label, self.appearance]];
        row.spacing = 18;
        NSStackView *stack = [NSStackView stackViewWithViews:@[row, detail]];
        stack.orientation = NSUserInterfaceLayoutOrientationVertical;
        stack.alignment = NSLayoutAttributeLeading;
        stack.spacing = 10;
        stack.translatesAutoresizingMaskIntoConstraints = NO;
        [self.settings.contentView addSubview:stack];
        [NSLayoutConstraint activateConstraints:@[
            [detail.widthAnchor constraintEqualToConstant:354],
            [stack.centerXAnchor constraintEqualToAnchor:self.settings.contentView.centerXAnchor],
            [stack.centerYAnchor constraintEqualToAnchor:self.settings.contentView.centerYAnchor]
        ]];
    }
    [self.settings makeKeyAndOrderFront:nil];
}
@end

static NSMenuItem *item(NSString *title, SEL action, NSString *key) {
    NSMenuItem *result = [[NSMenuItem alloc] initWithTitle:title action:action keyEquivalent:key];
    result.target = commands;
    return result;
}

void ox_install_commands(OXCommand send, unsigned char mode) {
    if (commands) return;
    commands = [OXCommands new];
    commands.send = send;
    ox_set_appearance(mode);
    NSMenu *bar = NSApp.mainMenu;
    if (!bar) NSApp.mainMenu = bar = [NSMenu new];
    NSMenu *application = bar.itemArray.firstObject.submenu;
    if (!application) {
        application = [[NSMenu alloc] initWithTitle:@"Oxiranyl"];
        [bar insertItemWithTitle:@"Oxiranyl" action:nil keyEquivalent:@"" atIndex:0].submenu = application;
        [application addItemWithTitle:@"About Oxiranyl" action:@selector(orderFrontStandardAboutPanel:) keyEquivalent:@""];
        [application addItem:NSMenuItem.separatorItem];
        [application addItemWithTitle:@"Quit Oxiranyl" action:@selector(terminate:) keyEquivalent:@"q"];
    }
    NSInteger index = MIN(2, application.numberOfItems);
    [application insertItem:item(@"Settings…", @selector(showSettings:), @",") atIndex:index];
    [application insertItem:NSMenuItem.separatorItem atIndex:index+1];

    NSMenu *file = [bar itemWithTitle:@"File"].submenu;
    if (!file) {
        file = [[NSMenu alloc] initWithTitle:@"File"];
        [bar insertItemWithTitle:@"File" action:nil keyEquivalent:@"" atIndex:1].submenu = file;
        [file addItemWithTitle:@"Close" action:@selector(performClose:) keyEquivalent:@"w"];
    }
    [file insertItem:item(@"Open…", @selector(openDocument:), @"o") atIndex:0];
    [file insertItem:item(@"Open Structure Library", @selector(openLibrary:), @"") atIndex:1];
    [file insertItem:NSMenuItem.separatorItem atIndex:2];
    NSMenu *help = NSApp.helpMenu;
    if (!help) {
        help = [[NSMenu alloc] initWithTitle:@"Help"];
        [bar addItemWithTitle:@"Help" action:nil keyEquivalent:@""].submenu = help;
        NSApp.helpMenu = help;
    }
    [help insertItem:item(@"Oxiranyl Guide", @selector(showGuide:), @"") atIndex:0];
}
