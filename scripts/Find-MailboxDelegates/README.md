---
title: Find-MailboxDelegates
type: script
category: PowerShell
summary: Collect Exchange mailbox permissions and build migration batches that keep delegates together for hybrid migrations.
author:
  - Alejandro Lopez
  - Sam Portelli
version: 1.0.1
published: "2018-07-24"
updated: "2026-12-15"
tags:
  - exchange
  - mailbox-migration
  - hybrid
  - delegates
  - permissions
format: ps1
featured: false
status: active
whatItIs: >-
  A PowerShell script for Exchange hybrid migrations to Exchange Online. It collects Full Access, Send
  As, Send on Behalf, and calendar permissions from on-premises mailboxes, finds associated delegates
  (spider-web batching), and writes CSV files with permissions, recommended migration batches, and a
  migration schedule in the format used by the Microsoft FastTrack Mail Migration team. It runs in the
  on-premises Exchange Management Shell and applies to Exchange 2010 through 2019.
whyUseIt:
  - Keep mailboxes that share a manager or delegate in the same migration batch so their access to each other's mailboxes isn't broken by cross-premises permission limits in a hybrid environment.
  - Choose which permission types to collect, and enumerate groups or exclude service accounts and groups.
  - Resume an interrupted run on large environments, or run only the batching and scheduling steps from an existing permissions file.
howToUse: |-
  1. Run the script from a machine with the Exchange Management Tools and the Active Directory PowerShell module. Choose the permission types to collect.
  2. The script collects permissions, finds batches based on them, and creates a migration schedule. Use `-GetPermissionsOnly`, `-BatchUsers`, or `-BatchUsersOnly` to run only some of these steps.
  3. Example that collects all permission types and enumerates groups:

     ```powershell
     .\Find-MailboxDelegates.ps1 -FullAccess -SendOnBehalfTo -SendAs -Calendar -EnumerateGroups
     ```
prerequisites:
  - "On-premises Exchange environment (2010 through 2019) with the Exchange Management Tools installed on the machine that runs the script"
  - "Active Directory PowerShell module"
  - "PowerShell 3.0 or later"
---

# Microsoft FastTrack Open Source - Find-MailboxDelegates

Migrating to Exchange Online (EXO) using Exchange Hybrid? Make sure to migrate mailboxes with the same manager or delegate (associated delegates) in the same batch, otherwise their access to each other's mailbox can break. Exchange hybrid supports cross-premises Full Access and Send on Behalf permissions with additional configuration, but Send As must be configured manually in both environments, and auto-mapping and folder permissions (such as calendar delegates) aren't supported. Mailboxes that receive an unsupported permission need to move at the same time as the mailbox that grants it. You can read all about it in [Permissions in Exchange hybrid deployments](https://learn.microsoft.com/exchange/permissions).

This script was developed to assist customers with their Exchange hybrid migrations into Exchange Online. It runs in the Exchange Management Shell for on-premises Exchange (2010 through 2019). With this script you can export on-premises permissions, find their associated delegates (ie spider web batching), and produce a report of mailbox batches that can be used to migrate mailboxes without impacting users.

## Usage

### Run

1. Collect permissions 
2. Find batches based on the output permissions
3. Create migration schedule (this is built in the format required by the Microsoft FastTrack Mail Migration team)

### Available switches and examples

* PARAMETER InputMailboxesCSV  
Use this parameter to specify a list of users to collect permissions for, rather than all mailboxes.
Make sure that the CSV file provided has a header titled "PrimarySMTPAddress"

* PARAMETER ExcludeServiceAcctsCSV  
In cases where you have service accounts with permissions to a large number of mailboxes, e.g. Blackberry service accounts, you can use this to exclude those accounts from the batching processing. 
Provide the path to a csv file (no header needed) with each service account primarySMTPaddress on its own line. 
 
* PARAMETER FullAccess  
Collect Full Access permissions. Keep in mind that "Full Access" permissions are now supported in cross premises scenarios. Not including "Full Access" will speed up processing. 

* PARAMETER SendOnBehalfTo    
Collect SendOnBehalfTo permissions

* PARAMETER Calendar  
Collect calendar permissions

* PARAMETER SendAs  
Collect Send As permissions

* PARAMETER EnumerateGroups  
This will enumerate groups that have permissions to mailboxes and include in the batching logic.

*This will slow down processing.*

* PARAMETER ExcludeGroupsCSV  
Use this to exclude groups that you don't want to enumerate. Provide the path to a csv file (no header needed) with each group name on its own line. 

* PARAMETER ExchServerFQDN  
Connect to a specific Exchange Server

* PARAMETER Resume  
Use this to resume the script in case of a failure while running the script on a large number of users. This way you don't have to start all over.
The way this works is that it will look for the progress xml file where it keeps track of mailboxes that are pending processing.
Make sure not to use in conjunction with the InputMailboxesCSV switch.

* PARAMETER BatchUsers  
Use this if you want to skip collecting permissions and only run Step 2 and Step 3. 
Make sure you have the permissions output file in the same directory (Find-MailboxDelegates-Permissions.csv).

* .PARAMETER BatchUsers  
Use this if you want to skip collecting permissions and only run Step 2 and Step 3.   
Make sure you have the permissions output file in the same directory (Find-MailboxDelegates-Permissions.csv).  

* .PARAMETER BatchUsersOnly  
Use this if you want to skip collecting permissions (step1) and creating a migration schedule (step 3). This won't require an active exchange session, but make sure you have the permissions output file in the same directory (Find-MailboxDelegates-Permissions.csv).  

* .PARAMETER AccountResourceEnv  
Switch to run the script taking into account an Account/Resource environment  

* EXAMPLE  
#Export only SendOnBehalfTo and Send As permissions and Enumerate Groups for all mailboxes.    
.\Find-MailboxDelegates.ps1 -SendOnBehalfTo -SendAs -EnumerateGroups

* EXAMPLE  
#Export only Full Access and Send As permissions and Enumerate Groups for the provided user list. Make sure to use "PrimarySMTPAddress" as header.   
.\Find-MailboxDelegates.ps1 -InputMailboxesCSV "C:\Users\administrator\Desktop\userlist.csv" -FullAccess -SendAs -EnumerateGroups

* EXAMPLE  
#Resume the script after a script interruption and failure to pick up on where it left off. Make sure to include the same switches as before EXCEPT the InputMailboxesCSV otherwise it'll yell at you  
.\Find-MailboxDelegates.ps1 -FullAccess -SendAs -EnumerateGroups -Resume

* EXAMPLE  
#Export all permissions and enumerate groups for all mailboxes  
.\Find-MailboxDelegates.ps1 -FullAccess -SendOnBehalfTo -SendAs -Calendar -EnumerateGroups 

* EXAMPLE  
#Export all permissions but don't enumerate groups for all mailboxes  
.\Find-MailboxDelegates.ps1 -FullAccess -SendOnBehalfTo -SendAs -Calendar

* EXAMPLE
#Export all permissions and exclude service accounts for all mailboxes  
.\Find-MailboxDelegates.ps1 -FullAccess -SendOnBehalfTo -SendAs -Calendar -ExcludeServiceAcctsCSV "c:\serviceaccts.csv"

* EXAMPLE  
#Export all permissions and exclude service accounts for all mailboxes  
.\Find-MailboxDelegates.ps1 -FullAccess -SendOnBehalfTo -SendAs -Calendar -ExcludeServiceAcctsCSV "c:\serviceaccts.csv" -ExcludeGroupsCSV "c:\groups.csv"

* .EXAMPLE  
#Skip collect permissions (assumes you already have a permissions output file) and only run Step 2 to batch users  
.\Find-MailboxDelegates.ps1 -BatchUsersOnly  

* .EXAMPLE  
#Skip collect permissions (assumes you already have a permissions output file) and only run Step 2 and 3 to batch users and creation migration schedule file  
.\Find-MailboxDelegates.ps1 -BatchUsers  

### External Dependencies

Powershell v3+
Exchange Management Tools

### FAQ  
* **I get one or multiple extremely large batch files, what's the best way to manage these?**   
If there is a large batch in the batches.csv file, using the batch analysis spreadsheet can help.  
FastTrackTips blog for migration permissions analysis -> https://aka.ms/permissions-analysis  

* **What's the best way to run this in extra large environments with 10s or 100s of thousands of mailboxes?**   
For extra large environments, please review the "Suggestions for Extra Large Environments" section in this [guide](./Find-MailboxDelegates-GUIDE.docx) 

## Applies To
- Exchange 2010
- Exchange 2013
- Exchange 2016
- Exchange 2019

## Author

|Author|Original Publish Date
|----|--------------------------
|Alejandro Lopez, Microsoft|July 24, 2018|
|Sam Portelli, Microsoft|July 24, 2018|

## Issues

Please report any issues you find to the [issues list](../../../../issues).

## Support Statement

The scripts, samples, and tools made available through the FastTrack Open Source initiative are provided as-is. These resources are developed in partnership with the community and do not represent official Microsoft software. As such, support is not available through premier or other official support channels. If you find an issue or have questions please reach out through the issues list and we'll do our best to assist, but there is no support SLA associated with these tools.

## Code of Conduct

This project has adopted the [Microsoft Open Source Code of Conduct](https://opensource.microsoft.com/codeofconduct/).
For more information see the [Code of Conduct FAQ](https://opensource.microsoft.com/codeofconduct/faq/) or
contact [opencode@microsoft.com](mailto:opencode@microsoft.com) with any additional questions or comments.

## Legal Notices

Microsoft and any contributors grant you a license to the Microsoft documentation and other content
in this repository under the [Creative Commons Attribution 4.0 International Public License](https://creativecommons.org/licenses/by/4.0/legalcode),
see the [LICENSE](https://github.com/Microsoft/FastTrack/blob/master/LICENSE) file, and grant you a license to any code in the repository under the [MIT License](https://opensource.org/licenses/MIT), see the
[LICENSE-CODE](https://github.com/Microsoft/FastTrack/blob/master/LICENSE-CODE) file.

Microsoft, Windows, Microsoft Azure and/or other Microsoft products and services referenced in the documentation
may be either trademarks or registered trademarks of Microsoft in the United States and/or other countries.
The licenses for this project do not grant you rights to use any Microsoft names, logos, or trademarks.
Microsoft's general trademark guidelines can be found at http://go.microsoft.com/fwlink/?LinkID=254653.

Privacy information can be found at https://privacy.microsoft.com/en-us/

Microsoft and any contributors reserve all others rights, whether under their respective copyrights, patents,
or trademarks, whether by implication, estoppel or otherwise.

